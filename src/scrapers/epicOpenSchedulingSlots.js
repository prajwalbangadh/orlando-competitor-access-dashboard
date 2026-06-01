import {
  EPIC_OPEN_SCHEDULING_TARGETS,
  createOpenSchedulingSession,
  delay,
  fetchSpecialtyData,
  fetchWorkflowData,
  normalizeAddress,
  normalizeProfileUrl,
  parseAddress,
  parseList,
  postJson,
  unique
} from "./epicOpenSchedulingApi.js";

const DEFAULT_SLOT_FLOWS = [
  {
    id: "adventhealth-internal-medicine-new-patient-any-location",
    system: "AdventHealth",
    market: "Systemwide",
    specialty: "Internal Medicine",
    appointmentType: "New Patient",
    reasonForVisit: "New Patient",
    locationSelection: "Any location",
    maxSlotLoads: 24
  },
  {
    id: "orlando-health-cardiology-oh-new-patient-not-medicaid",
    system: "Orlando Health",
    market: "Orlando",
    specialty: "Cardiology",
    appointmentType: "Orlando Health New Cardiology Patient",
    reasonForVisit: "Orlando Health New Cardiology Patient",
    organizationAnswer: "Orlando Health",
    medicaidAnswer: "Not Medicaid",
    visitReasonAnswer: "Check up",
    departmentNameExcludes: ["Florida Medical Clinic"],
    maxSlotLoads: 16
  },
  {
    id: "orlando-health-cardiology-oh-new-patient-medicaid",
    system: "Orlando Health",
    market: "Orlando",
    specialty: "Cardiology",
    appointmentType: "Orlando Health New Cardiology Patient",
    reasonForVisit: "Orlando Health New Cardiology Patient",
    organizationAnswer: "Orlando Health",
    medicaidAnswer: "Medicaid",
    visitReasonAnswer: "Check up",
    departmentNameExcludes: ["Florida Medical Clinic"],
    maxSlotLoads: 4
  },
  {
    id: "orlando-health-cardiology-fmc-new-patient-not-medicaid",
    system: "Orlando Health",
    market: "Orlando",
    specialty: "Cardiology",
    appointmentType: "Florida Medical Clinic Orlando Health New Cardiology Patient",
    reasonForVisit: "Florida Medical Clinic Orlando Health New Cardiology Patient",
    organizationAnswer: "Florida Medical Clinic Orlando Health",
    medicaidAnswer: "Not Medicaid",
    visitReasonAnswer: "Check up",
    departmentNameIncludes: ["Florida Medical Clinic"],
    maxSlotLoads: 16
  },
  {
    id: "orlando-health-cardiology-fmc-new-patient-medicaid",
    system: "Orlando Health",
    market: "Orlando",
    specialty: "Cardiology",
    appointmentType: "Florida Medical Clinic Orlando Health New Cardiology Patient",
    reasonForVisit: "Florida Medical Clinic Orlando Health New Cardiology Patient",
    organizationAnswer: "Florida Medical Clinic Orlando Health",
    medicaidAnswer: "Medicaid",
    visitReasonAnswer: "Check up",
    departmentNameIncludes: ["Florida Medical Clinic"],
    maxSlotLoads: 4
  }
];

export async function scrapeEpicOpenSchedulingSlots(options = {}) {
  const selectedSystems = parseList(options.systems);
  const selectedFlows = parseList(options.flows).map((value) => value.toLowerCase());
  const selectedSpecialties = parseList(options.specialties).map((value) => value.toLowerCase());
  const delayMs = Number(options.delayMs ?? 150);
  const maxSlotLoads = options.maxSlotLoads == null ? null : Number(options.maxSlotLoads);
  const maxSpecialties = options.maxSpecialties == null ? null : Number(options.maxSpecialties);
  const fullSweep = truthyOption(options.all) || truthyOption(options.fullSweep) || truthyOption(options.discoverAll);
  const onProgress = typeof options.onProgress === "function" ? options.onProgress : () => {};
  const scrapedAt = new Date().toISOString();
  const configuredFlows = DEFAULT_SLOT_FLOWS.filter((flow) => {
    const systemMatches = selectedSystems.length === 0
      || selectedSystems.some((system) => flow.system.toLowerCase().includes(system.toLowerCase()));
    const flowMatches = selectedFlows.length === 0
      || selectedFlows.some((selected) => flow.id.toLowerCase().includes(selected));
    return systemMatches && flowMatches;
  });
  const targets = EPIC_OPEN_SCHEDULING_TARGETS.filter((target) =>
    fullSweep
      ? selectedSystems.length === 0 || selectedSystems.some((system) => target.system.toLowerCase().includes(system.toLowerCase()))
      : configuredFlows.some((flow) => flow.system === target.system)
  );
  const slotRows = [];
  const runRows = [];

  for (const target of targets) {
    const session = await createOpenSchedulingSession(target);
    const workflowData = await fetchWorkflowData(session);
    const targetFlows = fullSweep
      ? await discoverSlotFlows({
        session,
        target,
        workflowData,
        selectedSpecialties,
        selectedFlows,
        maxSpecialties,
        maxSlotLoads,
        onProgress
      })
      : configuredFlows.filter((flow) => flow.system === target.system);
    onProgress({
      phase: "target_flows_discovered",
      system: target.system,
      flowCount: targetFlows.length
    });

    for (const [index, flow] of targetFlows.entries()) {
      if (index > 0 && delayMs > 0) {
        await delay(delayMs);
      }

      let run;
      try {
        onProgress({
          phase: "flow_started",
          system: target.system,
          index: index + 1,
          total: targetFlows.length,
          flowId: flow.id,
          specialty: flow.specialty,
          appointmentType: flow.appointmentType
        });
        run = await scrapeSlotFlow({
          session,
          target,
          workflowData,
          flow,
          scrapedAt,
          maxSlotLoads,
          delayMs
        });
      } catch (error) {
        run = failedRun(target, flow, scrapedAt, "flow_error", error.message);
      }

      slotRows.push(...run.slots);
      runRows.push(run.summary);
      onProgress({
        phase: "flow_completed",
        system: target.system,
        index: index + 1,
        total: targetFlows.length,
        flowId: flow.id,
        status: run.summary.status,
        slotCount: run.summary.slotCount
      });
    }
  }

  return {
    kind: "epic_open_scheduling_slots",
    scrapedAt,
    source: "Epic MyChart anonymous OpenScheduling public slot lookup",
    notes: [
      "Slot rows come from public anonymous OpenScheduling GetSlots responses.",
      "Decision-tree branches are answered only to reach public availability or public stop messages.",
      fullSweep
        ? "Full-sweep mode discovers public specialties and New Patient-style visit types instead of using only hand-entered example flows."
        : "Configured-flow mode only runs the explicit validated flows.",
      "No login, hold, reservation, confirmation, schedule, cancel, or booking endpoints are called."
    ],
    flows: runRows,
    slots: slotRows
  };
}

async function discoverSlotFlows({
  session,
  target,
  workflowData,
  selectedSpecialties,
  selectedFlows,
  maxSpecialties,
  maxSlotLoads,
  onProgress
}) {
  const specialties = filterSpecialties(workflowData.Specialties ?? [], selectedSpecialties, maxSpecialties);
  const flows = [];

  for (const [index, specialty] of specialties.entries()) {
    onProgress({
      phase: "specialty_discovery_started",
      system: target.system,
      index: index + 1,
      total: specialties.length,
      specialty: specialty.Name
    });
    const detail = await fetchSpecialtyData(session, specialty.Id);
    const discovered = discoverSpecialtySlotFlows({
      target,
      specialty,
      detail,
      maxSlotLoads
    });
    flows.push(...discovered);
    onProgress({
      phase: "specialty_discovery_completed",
      system: target.system,
      index: index + 1,
      total: specialties.length,
      specialty: specialty.Name,
      flowCount: discovered.length
    });
  }

  if (selectedFlows.length === 0) {
    return flows;
  }

  return flows.filter((flow) => selectedFlows.some((selected) => flow.id.toLowerCase().includes(selected)));
}

function discoverSpecialtySlotFlows({ target, specialty, detail, maxSlotLoads }) {
  const pairs = detail.ProviderDepartmentPairs ?? [];
  const supportedVisitTypeIds = new Set(
    pairs.flatMap((pair) => (pair.VisitTypeInformation ?? []).map((info) => info.VisitTypeID))
  );
  const visitTypes = (detail.VisitTypes ?? [])
    .filter((visitType) => supportedVisitTypeIds.has(visitType.ID));
  const newPatientVisitTypes = visitTypes.filter((visitType) => isNewPatientVisitType(visitType));
  const selectedVisitTypes = newPatientVisitTypes.length > 0 ? newPatientVisitTypes : visitTypes.slice(0, 1);
  const reasons = detail.ReasonsForVisit ?? [];
  const flows = [];

  for (const visitType of selectedVisitTypes) {
    const reason = selectReasonForVisit(reasons, visitType);
    if (!reason) {
      continue;
    }

    const baseFlow = {
      id: slugify([target.system, specialty.Name, visitType.DisplayName || visitType.Name || reason.Title].join("-")),
      system: target.system,
      market: target.market,
      specialty: specialty.Name,
      appointmentType: visitType.DisplayName || visitType.Name,
      reasonForVisit: reason.DisplayName || reason.Title,
      locationSelection: "All public locations",
      organizationAnswer: inferOrganizationAnswer(visitType),
      visitReasonAnswer: inferVisitReasonAnswer(visitType),
      maxSlotLoads: maxSlotLoads ?? defaultMaxSlotLoads(target)
    };

    if (target.system === "Orlando Health") {
      flows.push({
        ...baseFlow,
        id: `${baseFlow.id}-not-medicaid`,
        medicaidAnswer: "Not Medicaid"
      });
      flows.push({
        ...baseFlow,
        id: `${baseFlow.id}-medicaid`,
        medicaidAnswer: "Medicaid"
      });
    } else {
      flows.push(baseFlow);
    }
  }

  return flows;
}

async function scrapeSlotFlow({ session, target, workflowData, flow, scrapedAt, maxSlotLoads, delayMs }) {
  const workflowSettings = workflowData.WorkflowSettings ?? {};
  const specialty = findByName(workflowData.Specialties ?? [], flow.specialty, "Name");
  if (!specialty) {
    return failedRun(target, flow, scrapedAt, "specialty_not_found", `Specialty not found: ${flow.specialty}`);
  }

  let detail = await fetchSpecialtyData(session, specialty.Id);
  let reason = findByName(detail.ReasonsForVisit ?? [], flow.reasonForVisit, "Title")
    ?? findByName(detail.ReasonsForVisit ?? [], flow.reasonForVisit, "DisplayName");
  let visitType = findByName(detail.VisitTypes ?? [], flow.appointmentType, "DisplayName");
  if (!reason || !visitType) {
    return failedRun(
      target,
      flow,
      scrapedAt,
      "appointment_type_not_found",
      `Could not match reason or visit type for ${flow.appointmentType}`
    );
  }

  const rawWorkflow = buildRawWorkflow(workflowSettings);
  const lqf = await maybeCompleteDecisionTree({
    session,
    flow,
    visitType,
    reason,
    rawWorkflow,
    specialty,
    scrapedAt
  });

  if (lqf.stopScheduling) {
    return {
      slots: [],
      summary: buildRunSummary({
        target,
        flow,
        specialty,
        reason,
        visitType,
        scrapedAt,
        status: "stopped_by_public_decision_tree",
        message: lqf.message,
        decisionPrompts: lqf.prompts,
        slotRows: [],
        selectedPairCount: 0,
        loadsCompleted: 0,
        lastContinueInfo: null,
        errorCode: ""
      })
    };
  }

  if (lqf.override) {
    detail = await fetchSpecialtyData(session, specialty.Id, {
      isFirstLoad: false,
      schedulingOverridesString: JSON.stringify(lqf.override)
    });
    reason = findByName(detail.ReasonsForVisit ?? [], flow.reasonForVisit, "Title")
      ?? findByName(detail.ReasonsForVisit ?? [], flow.reasonForVisit, "DisplayName")
      ?? reason;
    visitType = findByName(detail.VisitTypes ?? [], flow.appointmentType, "DisplayName") ?? visitType;
  }

  const lookups = buildLookups(detail);
  const selectedPairs = selectProviderDepartmentPairs(detail.ProviderDepartmentPairs ?? [], visitType, lookups.departments, flow);
  if (selectedPairs.length === 0) {
    return failedRun(
      target,
      flow,
      scrapedAt,
      "provider_department_pairs_not_found",
      `No provider-department pairs matched ${flow.appointmentType}.`
    );
  }

  const request = buildSlotRequest({
    workflowSettings,
    rawWorkflow,
    specialty,
    reason,
    visitType,
    selectedPairs,
    lqf
  });
  const slotResult = await loadSlots({
    session,
    request,
    target,
    flow,
    specialty,
    reason,
    visitType,
    lookups,
    scrapedAt,
    maxSlotLoads: maxSlotLoads ?? flow.maxSlotLoads,
    delayMs
  });

  return {
    slots: slotResult.rows,
    summary: buildRunSummary({
      target,
      flow,
      specialty,
      reason,
      visitType,
      scrapedAt,
      status: slotResult.errorCode ? "slot_lookup_error" : "slots_captured",
      message: "",
      decisionPrompts: lqf.prompts,
      slotRows: slotResult.rows,
      selectedPairCount: selectedPairs.length,
      loadsCompleted: slotResult.loadsCompleted,
      lastContinueInfo: slotResult.lastContinueInfo,
      errorCode: slotResult.errorCode
    })
  };
}

async function maybeCompleteDecisionTree({ session, flow, visitType, reason, rawWorkflow }) {
  const treeId = visitType.AnonymousSchedulingDecisionTreeId;
  if (!treeId) {
    return { prompts: [], override: null, stopScheduling: false, message: "" };
  }

  const traversal = await traverseDecisionTree(session, flow, visitType, treeId, rawWorkflow);
  const override = {
    LqfIds: [treeId],
    HqaIds: [traversal.treeAnswerId],
    OriginalPrcId: visitType.ID,
    OriginalRfv: reason.CategoryValue,
    OriginalRfvLine: reason.Id
  };
  const body = postify({
    workflow: rawWorkflow,
    schedulingOverridesString: JSON.stringify(override),
    termIds: [],
    nonce: session.pageNonce
  });
  body.set("__RequestVerificationToken", session.csrfToken);
  const evaluated = await postJson(session, "Scheduling/Anonymous/EvaluateQuestionnaireAnswers", body);

  return {
    prompts: traversal.prompts,
    override,
    stopScheduling: Boolean(evaluated.StopScheduling),
    message: cleanHtmlText(evaluated.Instructions),
    evaluated
  };
}

async function traverseDecisionTree(session, flow, visitType, treeId, rawWorkflow) {
  let traversalInfo = {
    TreeID: treeId,
    TreeAnswerID: null,
    IsTraversalComplete: false,
    SourceWorkflow: 5,
    TreeWasDirty: false,
    TreeWasLocked: false,
    RestartTree: true,
    UseInProgress: false,
    AdditionalContext: {
      VisitTypeID: visitType.ID,
      TicketID: "",
      AppointmentRequestIds: [],
      OriginalApptDAT: "",
      FavoriteApptDAT: "",
      OrdersString: "",
      IsGuest: false,
      SchedulingWorkflowType: rawWorkflow.Type,
      TermIds: [],
      SchedGrouperIds: null,
      IsAuthenticatedWidget: false
    },
    ParentAnswerID: null
  };
  const prompts = [];
  let response = await postDecisionTreeStep(session, { traversalInfo });

  while (!response.TraversalInfo?.IsTraversalComplete) {
    const inputNode = response.NextInputNode;
    if (!inputNode?.Question) {
      throw new Error(`Decision tree did not return a question for ${flow.id}.`);
    }

    traversalInfo = response.TraversalInfo;
    traversalInfo.RestartTree = false;
    const answer = selectDecisionTreeAnswer(inputNode.Question, flow);
    prompts.push({
      prompt: inputNode.Question.Prompt,
      answer,
      choices: (inputNode.Question.Choices ?? []).map((choice) => choice.Text).filter(Boolean).join(" | ")
    });
    response = await postDecisionTreeStep(session, {
      traversalInfo,
      prevInputNode: {
        CSN: inputNode.CSN,
        ID: inputNode.ID,
        Type: inputNode.Type,
        IsFirst: inputNode.IsFirst,
        Question: null,
        Questionnaire: null,
        DecisionTree: null,
        DeclutterNavigationButtons: inputNode.DeclutterNavigationButtons
      },
      question: buildCoreQuestionAnswer(inputNode.Question, answer)
    });

    if (prompts.length > 12) {
      throw new Error(`Decision tree exceeded expected question count for ${flow.id}.`);
    }
  }

  return {
    prompts,
    treeAnswerId: response.TraversalInfo.TreeAnswerID
  };
}

async function postDecisionTreeStep(session, payload) {
  const body = postify(payload);
  body.set("__RequestVerificationToken", session.csrfToken);
  return postJson(session, "DecisionTrees/AnonymousDecisionTree/NextStep", body);
}

function selectDecisionTreeAnswer(question, flow) {
  const prompt = String(question.Prompt ?? "").toLowerCase();
  if (prompt.includes("orlando health or florida medical")) {
    return flow.organizationAnswer ?? "Orlando Health";
  }
  if (prompt.includes("new patient")) {
    return "Yes";
  }
  if (prompt.includes("age 18") || prompt.includes("18 or older")) {
    return "Yes";
  }
  if (prompt.includes("medicaid")) {
    return flow.medicaidAnswer ?? "Not Medicaid";
  }
  if (prompt.includes("reason for visit")) {
    return flow.visitReasonAnswer ?? "Check up";
  }
  return flow.defaultDecisionTreeAnswer ?? question.Choices?.[0]?.Text ?? "";
}

function buildCoreQuestionAnswer(question, answerText) {
  const answer = String(answerText ?? "").toLowerCase();
  const choice = (question.Choices ?? []).find((item) => String(item.Text ?? "").toLowerCase() === answer)
    ?? (question.Choices ?? []).find((item) => String(item.Text ?? "").toLowerCase().includes(answer));
  if (!choice) {
    throw new Error(`Could not answer decision tree prompt "${question.Prompt}" with "${answerText}".`);
  }

  return {
    ID: question.ID,
    DAT: question.DAT,
    QuestionType: question.QuestionType,
    ResponseType: question.ResponseType,
    IsRequired: question.IsRequired,
    IsMultiResponse: question.IsMultiResponse,
    IsTrigger: question.IsTrigger,
    IsEnabled: question.IsEnabled,
    DisplayStyle: question.DisplayStyle,
    DisplayStyleVal: question.DisplayStyleVal,
    Answer: {
      Choices: [{ Index: choice.Index }]
    }
  };
}

function buildRawWorkflow(settings) {
  return {
    Type: settings.WorkflowType,
    FinderType: settings.FinderType,
    IsGuest: false,
    IsAnonymous: true,
    IsFromPrelogin: settings.IsFromPrelogin,
    RescheduleDat: null,
    RootDecisionTreeId: settings.RootDecisionTreeId,
    DecisionTreeAnswerId: settings.DecisionTreeAnswerId,
    DecisionTreeNodeId: settings.DecisionTreeNodeId,
    DecisionTreeNodeCsn: settings.DecisionTreeNodeCsn,
    SchedulingControllerParams: {},
    SecureSessionToken: null,
    BrowserId: null,
    MultiApptSlotStepStartingView: null,
    MultiApptSlotStepSelectionView: null,
    IsAuthenticatedWidget: false
  };
}

function buildSlotRequest({ workflowSettings, rawWorkflow, specialty, reason, visitType, selectedPairs, lqf }) {
  return {
    workflow: rawWorkflow,
    appointmentBuilder: {
      Appointments: [
        {
          VisitTypeId: visitType.ID,
          PanelId: null,
          BundleId: null,
          RescheduleDat: null,
          TicketId: null,
          AppointmentRequestIds: [],
          ProviderDepartmentPairs: selectedPairs.map(toRawProviderDepartmentPair),
          Slot: "",
          OrderIds: [],
          LqfIds: lqf.override?.LqfIds ?? [],
          PatientAnswerIds: lqf.override?.HqaIds ?? [],
          OriginalVisitTypeId: lqf.override ? visitType.ID : null,
          AddToWaitList: null,
          SearchStartDte: null,
          SelectedTelehealthMode: visitType.DefaultTelehealthMode,
          HasTelehealthToggles: null,
          HasUsedTelehealthToggles: null,
          AccessCode: null,
          CanSkipLicensureCheck: null,
          InitialPoolLine: visitType.PoolLine,
          MaxPoolLine: visitType.MaxPoolLine,
          MaxPoolTier: visitType.MaxPoolTier
        }
      ],
      ReasonForVisitLine: reason.LineInWDF15000 || reason.Id,
      ReasonForVisitValue: reason.CategoryValue,
      ReasonForVisitAllowProviderSelection: reason.AllowProviderSelect,
      UseInsuranceForVisit: "",
      SpecialtyId: specialty.Id,
      ClientIANATimeZone: "America/New_York",
      SearchPriority: 0
    },
    startDte: workflowSettings.CurrentDTE,
    useSchedulingPreferences: false,
    continueInfo: null
  };
}

async function loadSlots({
  session,
  request,
  target,
  flow,
  specialty,
  reason,
  visitType,
  lookups,
  scrapedAt,
  maxSlotLoads,
  delayMs
}) {
  const rows = [];
  const seenSlots = new Set();
  let loadsCompleted = 0;
  let errorCode = "";
  let lastContinueInfo = null;

  for (let loadNumber = 1; loadNumber <= maxSlotLoads; loadNumber += 1) {
    const body = postify(request);
    body.set("__RequestVerificationToken", session.csrfToken);
    const data = await postJson(session, "Scheduling/Anonymous/GetSlots", body);
    loadsCompleted = loadNumber;
    errorCode = data.ErrorCode ?? "";
    lastContinueInfo = data.ContinueInfo ?? null;

    for (const solution of data.Solutions ?? []) {
      for (const slot of solution.Slots ?? []) {
        const slotKey = [
          flow.id,
          slot.ProviderId,
          slot.DepartmentId,
          slot.DisplayDateTimeUtc,
          slot.Dte,
          slot.StartTime,
          slot.LengthInMinutes
        ].join("|");
        if (seenSlots.has(slotKey)) {
          continue;
        }
        seenSlots.add(slotKey);

        rows.push(normalizeSlotRow({
          target,
          flow,
          specialty,
          reason,
          visitType,
          lookups,
          slot,
          loadNumber,
          continueInfo: data.ContinueInfo,
          scrapedAt
        }));
      }
    }

    request.continueInfo = data.ContinueInfo;
    if (errorCode || !data.ContinueInfo || data.ContinueInfo.IsStopSearch) {
      break;
    }
    if (delayMs > 0) {
      await delay(delayMs);
    }
  }

  return { rows, loadsCompleted, errorCode, lastContinueInfo };
}

function normalizeSlotRow({
  target,
  flow,
  specialty,
  reason,
  visitType,
  lookups,
  slot,
  loadNumber,
  continueInfo,
  scrapedAt
}) {
  const provider = lookups.providers.get(slot.ProviderId) ?? {};
  const department = lookups.departments.get(slot.DepartmentId) ?? {};
  const address = normalizeAddress(department.Address);
  const parsedAddress = parseAddress(address);

  return {
    system: target.system,
    market: target.market,
    flowId: flow.id,
    sourceType: "epic_open_scheduling_public_slots",
    specialty: specialty.Name,
    appointmentType: visitType.DisplayName,
    reasonForVisit: reason.DisplayName || reason.Title,
    locationSelection: flow.locationSelection || "",
    organizationAnswer: flow.organizationAnswer || "",
    medicaidAnswer: flow.medicaidAnswer || "",
    visitReasonAnswer: flow.visitReasonAnswer || "",
    providerName: provider.Name || "",
    providerLastFirst: provider.NameLastFirst || "",
    providerPublicId: provider.ID || slot.ProviderId || "",
    providerGender: provider.Gender || "",
    providerCredentials: provider.Credentials || "",
    providerLanguages: (provider.Languages ?? []).join(" | "),
    providerSpecialties: (provider.Specialties ?? []).map((item) => item.Title).filter(Boolean).join(" | "),
    profileUrl: normalizeProfileUrl(target, provider.WebPageUrl),
    imageUrl: provider.PhotoUrl || "",
    locationName: department.Name || "",
    departmentPublicId: department.ID || slot.DepartmentId || "",
    address,
    city: parsedAddress.city,
    state: parsedAddress.state,
    zip: parsedAddress.zip,
    phone: department.OverridePhoneNumber || department.PhoneNumber || "",
    dateString: slot.DateString || "",
    timeString: slot.TimeString || "",
    timeZone: slot.TimeZoneMarker || "",
    displayDateTimeUtc: slot.DisplayDateTimeUtc || "",
    dte: slot.Dte ?? "",
    displayDte: slot.DisplayDte ?? "",
    daysAhead: slot.DaysAhead ?? "",
    startTimeSeconds: slot.StartTime ?? "",
    lengthInMinutes: slot.LengthInMinutes ?? "",
    telehealthMode: slot.TelehealthMode ?? "",
    loadNumber,
    continueState: continueInfo?.State ?? "",
    searchRangeStartDte: continueInfo?.SearchRangeStartDte ?? "",
    searchRangeEndDte: continueInfo?.SearchRangeEndDte ?? "",
    sourceUrl: target.sourceUrl,
    scrapedAt
  };
}

function buildRunSummary({
  target,
  flow,
  specialty,
  reason,
  visitType,
  scrapedAt,
  status,
  message,
  decisionPrompts,
  slotRows,
  selectedPairCount,
  loadsCompleted,
  lastContinueInfo,
  errorCode
}) {
  return {
    system: target.system,
    market: target.market,
    flowId: flow.id,
    status,
    specialty: specialty?.Name ?? flow.specialty,
    appointmentType: visitType?.DisplayName ?? flow.appointmentType,
    reasonForVisit: reason?.DisplayName || reason?.Title || flow.reasonForVisit,
    locationSelection: flow.locationSelection || "",
    organizationAnswer: flow.organizationAnswer || "",
    medicaidAnswer: flow.medicaidAnswer || "",
    visitReasonAnswer: flow.visitReasonAnswer || "",
    selectedProviderDepartmentPairCount: selectedPairCount,
    slotCount: slotRows.length,
    providerCount: unique(slotRows.map((row) => row.providerPublicId)).length,
    departmentCount: unique(slotRows.map((row) => row.departmentPublicId)).length,
    earliestDate: slotRows[0]?.dateString ?? "",
    earliestTime: slotRows[0]?.timeString ?? "",
    earliestTimeZone: slotRows[0]?.timeZone ?? "",
    loadsCompleted,
    lastSearchRangeStartDte: lastContinueInfo?.SearchRangeStartDte ?? "",
    lastSearchRangeEndDte: lastContinueInfo?.SearchRangeEndDte ?? "",
    errorCode,
    stopMessage: message,
    decisionTreePath: (decisionPrompts ?? []).map((item) => `${item.prompt} => ${item.answer}`).join(" | "),
    sourceUrl: target.sourceUrl,
    scrapedAt
  };
}

function failedRun(target, flow, scrapedAt, status, message) {
  return {
    slots: [],
    summary: buildRunSummary({
      target,
      flow,
      specialty: null,
      reason: null,
      visitType: null,
      scrapedAt,
      status,
      message,
      decisionPrompts: [],
      slotRows: [],
      selectedPairCount: 0,
      loadsCompleted: 0,
      lastContinueInfo: null,
      errorCode: status
    })
  };
}

function selectProviderDepartmentPairs(pairs, visitType, departmentsById, flow) {
  return pairs.filter((pair) => {
    const supportsVisitType = (pair.VisitTypeInformation ?? []).some((info) => info.VisitTypeID === visitType.ID);
    if (!supportsVisitType) {
      return false;
    }

    const departmentName = departmentsById.get(pair.DepartmentId)?.Name ?? "";
    if (flow.departmentNameIncludes?.length > 0) {
      return flow.departmentNameIncludes.some((fragment) => departmentName.toLowerCase().includes(fragment.toLowerCase()));
    }
    if (flow.departmentNameExcludes?.length > 0) {
      return !flow.departmentNameExcludes.some((fragment) => departmentName.toLowerCase().includes(fragment.toLowerCase()));
    }
    return true;
  });
}

function toRawProviderDepartmentPair(pair) {
  return {
    ProviderId: pair.ProviderId,
    DepartmentId: pair.DepartmentId,
    ChildProviderIds: pair.ChildProviderIds ?? [],
    IsTeamMember: pair.IsTeamMember,
    PoolLine: pair.PoolLine,
    PoolTier: pair.PoolTier
  };
}

function buildLookups(detail) {
  return {
    providers: new Map((detail.Providers ?? []).map((provider) => [provider.ID, provider])),
    departments: new Map((detail.Departments ?? []).map((department) => [department.ID, department]))
  };
}

function findByName(items, name, field) {
  const target = String(name ?? "").toLowerCase();
  return items.find((item) => String(item[field] ?? "").toLowerCase() === target)
    ?? items.find((item) => String(item[field] ?? "").toLowerCase().includes(target));
}

function filterSpecialties(specialties, selectedSpecialties, maxSpecialties) {
  let filtered = specialties;

  if (selectedSpecialties.length > 0) {
    filtered = specialties.filter((specialty) =>
      selectedSpecialties.some((selected) => specialty.Name.toLowerCase().includes(selected))
    );
  }

  if (maxSpecialties != null && Number.isFinite(maxSpecialties)) {
    filtered = filtered.slice(0, Math.max(0, maxSpecialties));
  }

  return filtered;
}

function isNewPatientVisitType(visitType) {
  const label = String(visitType.DisplayName || visitType.Name || "").toLowerCase();
  return label.includes("new patient") || label.includes("new cardiology patient");
}

function selectReasonForVisit(reasons, visitType) {
  const visitLabel = String(visitType.DisplayName || visitType.Name || "").toLowerCase();
  const directScheduleReasons = reasons.filter((reason) => reason.CanDirectSchedule !== false);
  const candidates = directScheduleReasons.length > 0 ? directScheduleReasons : reasons;
  const newPatientReason = candidates.find((reason) =>
    [reason.Title, reason.DisplayName].some((value) => String(value ?? "").toLowerCase().includes("new patient"))
  );
  if (isNewPatientVisitType(visitType) && newPatientReason) {
    return newPatientReason;
  }

  return candidates.find((reason) =>
    [reason.Title, reason.DisplayName].some((value) => {
      const label = String(value ?? "").toLowerCase();
      return label && (label === visitLabel || visitLabel.includes(label) || label.includes(visitLabel));
    })
  ) ?? candidates[0] ?? null;
}

function inferOrganizationAnswer(visitType) {
  const label = String(visitType.DisplayName || visitType.Name || "").toLowerCase();
  return label.includes("florida medical clinic")
    ? "Florida Medical Clinic Orlando Health"
    : "Orlando Health";
}

function inferVisitReasonAnswer(visitType) {
  const label = String(visitType.DisplayName || visitType.Name || "").toLowerCase();
  if (label.includes("lab")) {
    return "Lab";
  }
  if (label.includes("physical")) {
    return "Physical";
  }
  return "Check up";
}

function defaultMaxSlotLoads(target) {
  return target.system === "AdventHealth" ? 8 : 8;
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function truthyOption(value) {
  return value === true || String(value).toLowerCase() === "true" || String(value).toLowerCase() === "yes";
}

function postify(object, prefix = "", params = new URLSearchParams()) {
  for (const key in object) {
    const value = object[key];
    const name = Number.isFinite(Number(key))
      ? `${prefix || ""}[${key}]`
      : `${prefix ? `${prefix}.` : ""}${key}`;

    if (["number", "string", "boolean"].includes(typeof value)) {
      params.append(name, String(value));
    } else if (value && typeof value === "object") {
      postify(value, name, params);
    }
  }
  return params;
}

function cleanHtmlText(value) {
  return String(value ?? "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}
