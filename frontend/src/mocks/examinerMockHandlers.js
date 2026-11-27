import { delay } from './delay';
import {
  examinerAnnouncementsSeed,
  examinerAuditSeed,
  examinerCategories,
  examinerDisputesSeed,
  examinerExamsSeed,
  examinerLiveAttemptsSeed,
  examinerScriptsSeed,
} from './examinerMockSeed';
import {
  mockAdminQuestions,
  mockAttempts,
  mockPreferencesByUser,
  mockUsers,
} from './mockDb';
import {
  AttemptStatus,
  DisputeStatus,
  ExamAuditAction,
  ExamStatus,
  GradingLayout,
  GradingTab,
  ObservedDifficulty,
  ParticipantState,
  PreferencesDefaults,
  QuestionType,
  Role,
} from '../utils/constants';
import { storage } from '../utils/storage';

function makeError(status, code, message, errors = null) {
  const err = new Error(message);
  err.normalized = { status, code, message, errors };
  return err;
}

function requireExaminer() {
  const token = storage.getRaw('es_token');
  if (!token || !token.startsWith('mock-jwt-')) {
    throw makeError(401, 'Unauthorized', 'Session expired');
  }
  const userId = token.replace('mock-jwt-', '');
  const user = mockUsers.find((u) => u.id === userId);
  if (!user) throw makeError(401, 'Unauthorized', 'Session expired');
  if (user.role !== Role.Examiner) {
    throw makeError(403, 'Forbidden', 'Examiner access required.');
  }
  return user;
}

function getExamStatus(exam, nowMs = Date.now()) {
  if (!exam.isPublished) return ExamStatus.Draft;
  const startMs = Date.parse(exam.startAt);
  const endMs = Date.parse(exam.endAt);
  if (nowMs < startMs) return ExamStatus.Upcoming;
  if (nowMs >= startMs && nowMs < endMs) return ExamStatus.Ongoing;
  return ExamStatus.Completed;
}

function getExamAttempts(examId) {
  const live = examinerLiveAttemptsSeed.filter((a) => a.examId === examId);
  const scripts = examinerScriptsSeed.filter((s) => s.examId === examId);
  return { live, scripts };
}

function hasAnyAttemptStarted(examId) {
  const { live, scripts } = getExamAttempts(examId);
  return live.length > 0 || scripts.length > 0;
}

function requireOwnExam(examId, examinerId) {
  const exam = examinerExamsSeed.find((e) => e.examId === examId);
  if (!exam || exam.ownerId !== examinerId) {
    throw makeError(404, 'NotFound', 'Exam not found');
  }
  return exam;
}

function computeScriptScores(script) {
  let autoScore = 0;
  let autoMax = 0;
  let mcqCorrect = 0;
  let mcqTotal = 0;
  let writtenPending = 0;
  let writtenGraded = 0;
  let writtenTotal = 0;
  let writtenScore = 0;
  let totalMarks = 0;

  for (const q of script.questions) {
    totalMarks += q.marks;
    if (q.type === QuestionType.Written) {
      writtenTotal += 1;
      if (q.awardedMarks === null || q.awardedMarks === undefined) {
        writtenPending += 1;
      } else {
        writtenGraded += 1;
        writtenScore += Number(q.awardedMarks);
      }
    } else {
      mcqTotal += 1;
      autoMax += q.marks;
      const awarded = Number(q.awardedMarks || 0);
      autoScore += awarded;
      if (awarded > 0) mcqCorrect += 1;
    }
  }

  return {
    autoScore,
    autoMax,
    mcqCorrect,
    mcqTotal,
    writtenPending,
    writtenGraded,
    writtenTotal,
    writtenScore,
    totalScore: autoScore + writtenScore,
    totalMarks,
  };
}

function buildReviewChecks(exam) {
  const assignedMarks = exam.questions.reduce((s, q) => s + Number(q.marks || 0), 0);
  const startMs = Date.parse(exam.startAt);
  const endMs = Date.parse(exam.endAt);
  const windowMins = Math.floor((endMs - startMs) / 60000);

  const checks = [
    {
      key: 'title',
      label: 'Exam title provided',
      passed: Boolean(exam.title && exam.title.trim().length >= 3),
      message: 'Title must be at least 3 characters.',
      step: 'details',
    },
    {
      key: 'instructions',
      label: 'Candidate instructions provided',
      passed: Boolean(exam.instructions && exam.instructions.trim().length > 0),
      message: 'Add instructions shown in the candidate lobby.',
      step: 'details',
    },
    {
      key: 'schedule',
      label: 'Valid start and end schedule',
      passed: !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs,
      message: 'End time must be after start time.',
      step: 'details',
    },
    {
      key: 'duration',
      label: 'Duration fits within schedule window',
      passed: exam.durationMinutes > 0 && windowMins >= exam.durationMinutes,
      message: `Duration (${exam.durationMinutes}m) exceeds window (${windowMins}m).`,
      step: 'details',
    },
    {
      key: 'questions',
      label: 'At least one question assigned',
      passed: exam.questions.length > 0,
      message: 'Add at least 1 question to the exam.',
      step: 'questions',
    },
    {
      key: 'marks',
      label: 'Assigned marks equal total marks',
      passed: Math.abs(assignedMarks - exam.totalMarks) < 0.01,
      message: `Assigned ${assignedMarks.toFixed(1)} vs Total ${Number(exam.totalMarks).toFixed(1)}.`,
      step: 'questions',
    },
    {
      key: 'candidates',
      label: 'At least one candidate enrolled',
      passed: exam.enrolledCandidateIds.length > 0,
      message: 'Enrol at least 1 candidate.',
      step: 'candidates',
    },
    {
      key: 'pass',
      label: 'Pass percentage configured',
      passed: exam.passPercentage > 0 && exam.passPercentage <= 100,
      message: 'Pass percentage must be between 1 and 100.',
      step: 'details',
    },
  ];

  return {
    checks,
    canPublish: checks.every((c) => c.passed),
  };
}

export const examinerMockHandlers = {
  async getExaminerDashboard() {
    await delay();
    const user = requireExaminer();
    const nowMs = Date.now();
    const myExams = examinerExamsSeed.filter((e) => e.ownerId === user.id);

    const liveExams = myExams.filter((e) => getExamStatus(e, nowMs) === ExamStatus.Ongoing);
    const upcomingExams = myExams
      .filter((e) => getExamStatus(e, nowMs) === ExamStatus.Upcoming)
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
    const completedExams = myExams.filter((e) => getExamStatus(e, nowMs) === ExamStatus.Completed);

    let live = null;
    if (liveExams.length > 0) {
      const first = liveExams[0];
      const attempts = examinerLiveAttemptsSeed.filter((a) => a.examId === first.examId);
      const onlineCount = attempts.filter(
        (a) =>
          a.status === AttemptStatus.InProgress &&
          nowMs - Date.parse(a.lastSeenAt) <= 45000
      ).length;
      live = {
        examId: first.examId,
        title: first.title,
        enrolled: first.enrolledCandidateIds.length,
        online: onlineCount,
        startedAt: first.startAt,
        elapsedSeconds: Math.max(0, Math.floor((nowMs - Date.parse(first.startAt)) / 1000)),
        endAt: first.endAt,
        count: liveExams.length,
      };
    }

    const upcoming =
      upcomingExams.length > 0
        ? {
            examId: upcomingExams[0].examId,
            title: upcomingExams[0].title,
            startAt: upcomingExams[0].startAt,
            enrolled: upcomingExams[0].enrolledCandidateIds.length,
            count: upcomingExams.length,
          }
        : null;

    let pendingScripts = 0;
    let gradedScripts = 0;
    let totalScripts = 0;
    const gradingExams = [];
    const readyToPublish = [];

    for (const ex of completedExams) {
      const scripts = examinerScriptsSeed.filter((s) => s.examId === ex.examId);
      const pending = scripts.filter((s) => !s.isGraded).length;
      const graded = scripts.filter((s) => s.isGraded).length;
      pendingScripts += pending;
      gradedScripts += graded;
      totalScripts += scripts.length;
      if (pending > 0) {
        gradingExams.push({ examId: ex.examId, title: ex.title, pending });
      } else if (scripts.length > 0 && !ex.resultsPublished) {
        readyToPublish.push({ examId: ex.examId, title: ex.title, gradedCount: graded });
      }
    }

    const myExamIds = new Set(myExams.map((e) => e.examId));
    const activity = examinerAuditSeed
      .filter((a) => myExamIds.has(a.examId))
      .slice(0, 8)
      .map((a) => ({
        at: a.at,
        kind: a.action,
        text: a.details,
        examId: a.examId,
      }));

    const activeAttempts = examinerLiveAttemptsSeed.filter(
      (a) => myExamIds.has(a.examId) && a.status === AttemptStatus.InProgress
    );
    const onlineNow = activeAttempts.filter(
      (a) => nowMs - Date.parse(a.lastSeenAt) <= 45000
    ).length;

    const signalCounts = {
      TabHidden: 0,
      FullscreenExit: 0,
      Offline: 0,
      Reconnected: 0,
      PasteBlocked: 0,
      LateSyncRejected: 0,
      DeviceResume: 0,
    };
    for (const att of examinerLiveAttemptsSeed) {
      if (!myExamIds.has(att.examId)) continue;
      for (const inc of att.incidents || []) {
        signalCounts[inc.type] = (signalCounts[inc.type] || 0) + 1;
      }
    }

    const openDisputes = examinerDisputesSeed.filter(
      (d) => myExamIds.has(d.examId) && d.status === DisputeStatus.Open
    ).length;

    return {
      serverNow: new Date(nowMs).toISOString(),
      live,
      upcoming,
      grading: {
        pendingScripts,
        gradedScripts,
        totalScripts,
        exams: gradingExams,
      },
      readyToPublish,
      activity,
      health: {
        onlineNow,
        activeAttempts: activeAttempts.length,
        incidentSignalsToday: signalCounts,
        openDisputes,
      },
    };
  },

  async getExaminerAllAudit({ page = 1, pageSize = 15 } = {}) {
    await delay();
    const user = requireExaminer();
    const myExamIds = new Set(
      examinerExamsSeed.filter((e) => e.ownerId === user.id).map((e) => e.examId)
    );
    const list = examinerAuditSeed.filter((a) => myExamIds.has(a.examId));
    const startIdx = (page - 1) * pageSize;
    return {
      items: list.slice(startIdx, startIdx + pageSize),
      total: list.length,
      page,
      pageSize,
    };
  },

  async getExaminerQuestions({
    search = '',
    categoryId = '',
    difficulty = '',
    type = '',
    mine = false,
    unused = false,
    page = 1,
    pageSize = 8,
  } = {}) {
    await delay();
    const user = requireExaminer();
    const catObj = examinerCategories.find((c) => c.id === categoryId);
    const q = search.trim().toLowerCase();

    const activePool = mockAdminQuestions.filter((item) => !item.archived);

    const stats = {
      total: activePool.length,
      written: activePool.filter((i) => i.type === QuestionType.Written).length,
      usedInExams: activePool.filter((i) => i.usedInExams > 0).length,
      unused: activePool.filter((i) => i.usedInExams === 0).length,
    };

    const filtered = activePool.filter((item) => {
      if (catObj && item.category !== catObj.name) return false;
      if (difficulty && item.difficulty !== difficulty) return false;
      if (type && item.type !== type) return false;
      if (mine && item.createdByName !== user.fullName) return false;
      if (unused && item.usedInExams > 0) return false;
      if (q && !item.text.toLowerCase().includes(q) && !item.id.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const startIdx = (Math.max(1, page) - 1) * pageSize;
    const items = filtered.slice(startIdx, startIdx + pageSize).map((item) => {
      const cat = examinerCategories.find((c) => c.name === item.category);
      return {
        id: item.id,
        type: item.type,
        text: item.text,
        categoryId: cat?.id || 'cat-db',
        category: item.category,
        difficulty: item.difficulty,
        marks: item.marks,
        usedInExams: item.usedInExams,
        createdById: item.createdByName === user.fullName ? user.id : 'u-other',
        createdByName: item.createdByName,
        canEdit: item.createdByName === user.fullName,
        optionsCount: (item.options || []).length,
        correctCount: (item.options || []).filter((o) => o.isCorrect).length,
      };
    });

    return { items, total: filtered.length, stats, page, pageSize };
  },

  async getExaminerQuestion(id) {
    await delay(150, 300);
    const user = requireExaminer();
    const item = mockAdminQuestions.find((q) => q.id === id && !q.archived);
    if (!item) throw makeError(404, 'NotFound', 'Question not found');
    const cat = examinerCategories.find((c) => c.name === item.category);
    return {
      ...item,
      categoryId: cat?.id || 'cat-db',
      modelAnswer: item.markingScheme || '',
      canEdit: item.createdByName === user.fullName,
      rowVersion: item.rowVersion || 1,
    };
  },

  async createExaminerQuestion(payload) {
    await delay();
    const user = requireExaminer();
    const cat = examinerCategories.find((c) => c.id === payload.categoryId);
    if (!cat) throw makeError(400, 'ValidationError', 'Invalid category.');

    const num = String(450 + mockAdminQuestions.length).padStart(4, '0');
    const id = `Q-${num}`;
    const newQ = {
      id,
      type: payload.type,
      text: payload.text.trim(),
      category: cat.name,
      difficulty: payload.difficulty,
      marks: Number(payload.marks),
      createdByName: user.fullName,
      usedInExams: 0,
      options: (payload.options || []).map((o, idx) => ({
        id: `${id}-opt-${idx + 1}`,
        text: o.text.trim(),
        isCorrect: !!o.isCorrect,
      })),
      markingScheme: payload.modelAnswer || '',
      rowVersion: 1,
    };
    mockAdminQuestions.unshift(newQ);
    return { ...newQ, categoryId: cat.id, canEdit: true };
  },

  async updateExaminerQuestion(id, payload) {
    await delay();
    const user = requireExaminer();
    const item = mockAdminQuestions.find((q) => q.id === id && !q.archived);
    if (!item) throw makeError(404, 'NotFound', 'Question not found');
    if (item.createdByName !== user.fullName) {
      throw makeError(403, 'Forbidden', 'Only the creator can edit this question.');
    }

    const usedInPublished = examinerExamsSeed.some(
      (ex) => ex.isPublished && ex.questions.some((q) => q.questionId === id)
    );
    if (usedInPublished) {
      throw makeError(
        409,
        'QuestionInUse',
        'This question is used in a published exam. Duplicate it to make changes.'
      );
    }

    const cat = examinerCategories.find((c) => c.id === payload.categoryId);
    item.type = payload.type;
    item.text = payload.text.trim();
    if (cat) item.category = cat.name;
    item.difficulty = payload.difficulty;
    item.marks = Number(payload.marks);
    item.options = (payload.options || []).map((o, idx) => ({
      id: o.id || `${id}-opt-${idx + 1}`,
      text: o.text.trim(),
      isCorrect: !!o.isCorrect,
    }));
    item.markingScheme = payload.modelAnswer || '';
    item.rowVersion = (item.rowVersion || 1) + 1;
    return { ...item, categoryId: cat?.id || 'cat-db', canEdit: true };
  },

  async duplicateExaminerQuestion(id) {
    await delay();
    const user = requireExaminer();
    const src = mockAdminQuestions.find((q) => q.id === id);
    if (!src) throw makeError(404, 'NotFound', 'Question not found');
    const num = String(450 + mockAdminQuestions.length).padStart(4, '0');
    const newId = `Q-${num}`;
    const copy = {
      ...src,
      id: newId,
      text: `${src.text} (Copy)`,
      createdByName: user.fullName,
      usedInExams: 0,
      options: (src.options || []).map((o, idx) => ({
        ...o,
        id: `${newId}-opt-${idx + 1}`,
      })),
      rowVersion: 1,
    };
    mockAdminQuestions.unshift(copy);
    return copy;
  },

  async archiveExaminerQuestion(id) {
    await delay();
    const user = requireExaminer();
    const item = mockAdminQuestions.find((q) => q.id === id);
    if (!item) throw makeError(404, 'NotFound', 'Question not found');
    if (item.createdByName !== user.fullName) {
      throw makeError(403, 'Forbidden', 'Only the creator can archive this question.');
    }
    item.archived = true;
  },

  async getExaminerCategories() {
    await delay(100, 200);
    requireExaminer();
    return [...examinerCategories];
  },

  async createExaminerCategory({ name }) {
    await delay(150, 300);
    requireExaminer();
    const trimmed = (name || '').trim();
    if (!trimmed) throw makeError(400, 'ValidationError', 'Category name is required.');
    if (examinerCategories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      throw makeError(409, 'CategoryExists', 'A category with this name already exists.');
    }
    const cat = { id: `cat-${Date.now()}`, name: trimmed };
    examinerCategories.push(cat);
    return cat;
  },

  async getExaminerExams({ status = '', search = '', page = 1, pageSize = 10 } = {}) {
    await delay();
    const user = requireExaminer();
    const nowMs = Date.now();
    const myExams = examinerExamsSeed.filter((e) => e.ownerId === user.id);

    const mapped = myExams.map((e) => {
      const st = getExamStatus(e, nowMs);
      const { live, scripts } = getExamAttempts(e.examId);
      const submittedCount =
        st === ExamStatus.Completed
          ? scripts.length
          : live.filter((a) => a.status !== AttemptStatus.InProgress).length;
      const pendingGradingCount = scripts.filter((s) => !s.isGraded).length;
      return {
        examId: e.examId,
        title: e.title,
        status: st,
        startAt: e.startAt,
        endAt: e.endAt,
        durationMinutes: e.durationMinutes,
        questionCount: e.questions.length,
        totalMarks: e.totalMarks,
        enrolledCount: e.enrolledCandidateIds.length,
        submittedCount,
        pendingGradingCount,
        resultsPublished: e.resultsPublished,
      };
    });

    const counts = {
      All: mapped.length,
      Ongoing: mapped.filter((e) => e.status === ExamStatus.Ongoing).length,
      Upcoming: mapped.filter((e) => e.status === ExamStatus.Upcoming).length,
      Completed: mapped.filter((e) => e.status === ExamStatus.Completed).length,
      Draft: mapped.filter((e) => e.status === ExamStatus.Draft).length,
    };

    const ongoingIds = new Set(
      mapped.filter((e) => e.status === ExamStatus.Ongoing).map((e) => e.examId)
    );
    const connectedNow = examinerLiveAttemptsSeed.filter(
      (a) =>
        ongoingIds.has(a.examId) &&
        a.status === AttemptStatus.InProgress &&
        nowMs - Date.parse(a.lastSeenAt) <= 45000
    ).length;

    const nextUpcoming = mapped
      .filter((e) => e.status === ExamStatus.Upcoming)
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0];

    const tiles = {
      liveSessions: counts.Ongoing,
      connectedNow,
      nextUpcomingAt: nextUpcoming ? nextUpcoming.startAt : null,
      totalSubmissions: mapped.reduce((s, e) => s + e.submittedCount, 0),
      drafts: counts.Draft,
    };

    const q = search.trim().toLowerCase();
    const filtered = mapped.filter((e) => {
      if (status && e.status !== status) return false;
      if (q && !e.title.toLowerCase().includes(q)) return false;
      return true;
    });

    const startIdx = (Math.max(1, page) - 1) * pageSize;
    return {
      items: filtered.slice(startIdx, startIdx + pageSize),
      total: filtered.length,
      counts,
      tiles,
      page,
      pageSize,
    };
  },

  async createExaminerExam({ title }) {
    await delay();
    const user = requireExaminer();
    const trimmed = (title || '').trim() || 'Untitled Exam';
    const examId = `ex-${Date.now()}`;
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    const end = new Date(tomorrow.getTime() + 3 * 3600 * 1000);

    examinerExamsSeed.unshift({
      examId,
      ownerId: user.id,
      ownerName: user.fullName,
      title: trimmed,
      instructions: '',
      startAt: tomorrow.toISOString(),
      endAt: end.toISOString(),
      durationMinutes: 60,
      totalMarks: 20.0,
      passPercentage: 50,
      multiSelectScoring: MultiSelectScoring.PartialWithPenalty,
      disputeWindowHours: 48,
      shuffleQuestions: false,
      shuffleOptions: false,
      isPublished: false,
      resultsPublished: false,
      resultsPublishedAt: null,
      rowVersion: 1,
      questions: [],
      enrolledCandidateIds: [],
    });

    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId,
      at: new Date().toISOString(),
      action: ExamAuditAction.ExamCreated,
      details: `Created draft exam "${trimmed}"`,
    });

    return { examId };
  },

  async deleteExaminerExam(id) {
    await delay();
    const user = requireExaminer();
    const idx = examinerExamsSeed.findIndex((e) => e.examId === id);
    if (idx === -1 || examinerExamsSeed[idx].ownerId !== user.id) {
      throw makeError(404, 'NotFound', 'Exam not found');
    }
    if (examinerExamsSeed[idx].isPublished) {
      throw makeError(409, 'ExamLocked', 'Only draft exams can be deleted.');
    }
    examinerExamsSeed.splice(idx, 1);
  },

  async getExaminerExam(id) {
    await delay(150, 300);
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);
    const status = getExamStatus(exam, Date.now());
    const attemptsExist = hasAnyAttemptStarted(exam.examId);
    const locked =
      exam.isPublished &&
      (status === ExamStatus.Ongoing || status === ExamStatus.Completed || attemptsExist);

    const questions = exam.questions.map((item, idx) => {
      const q = mockAdminQuestions.find((x) => x.id === item.questionId) || {};
      return {
        questionId: item.questionId,
        order: idx + 1,
        type: q.type || QuestionType.SingleChoice,
        text: q.text || 'Question',
        difficulty: q.difficulty || 'Medium',
        category: q.category || 'General',
        marks: Number(item.marks),
      };
    });

    const assignedMarks = questions.reduce((s, q) => s + q.marks, 0);

    return {
      examId: exam.examId,
      title: exam.title,
      instructions: exam.instructions,
      startAt: exam.startAt,
      endAt: exam.endAt,
      durationMinutes: exam.durationMinutes,
      totalMarks: exam.totalMarks,
      passPercentage: exam.passPercentage,
      multiSelectScoring: exam.multiSelectScoring,
      disputeWindowHours: exam.disputeWindowHours,
      shuffleQuestions: exam.shuffleQuestions,
      shuffleOptions: exam.shuffleOptions,
      isPublished: exam.isPublished,
      status,
      locked,
      attemptsExist,
      lockReason: locked
        ? 'Locked because candidates have started or the exam window has begun.'
        : null,
      rowVersion: exam.rowVersion,
      questions,
      assignedMarks,
      enrolledCount: exam.enrolledCandidateIds.length,
    };
  },

  async updateExaminerExam(id, payload) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);
    const status = getExamStatus(exam, Date.now());
    if (exam.isPublished && (status !== ExamStatus.Upcoming || hasAnyAttemptStarted(id))) {
      throw makeError(409, 'ExamLocked', 'This exam is locked and cannot be edited.');
    }

    Object.assign(exam, {
      title: payload.title.trim(),
      instructions: payload.instructions,
      startAt: payload.startAt,
      endAt: payload.endAt,
      durationMinutes: Number(payload.durationMinutes),
      totalMarks: Number(payload.totalMarks),
      passPercentage: Number(payload.passPercentage),
      multiSelectScoring: payload.multiSelectScoring,
      disputeWindowHours: Number(payload.disputeWindowHours),
      shuffleQuestions: !!payload.shuffleQuestions,
      shuffleOptions: !!payload.shuffleOptions,
      rowVersion: exam.rowVersion + 1,
    });

    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId: exam.examId,
      at: new Date().toISOString(),
      action: ExamAuditAction.ExamUpdated,
      details: `Updated exam details for "${exam.title}"`,
    });

    return this.getExaminerExam(id);
  },

  async updateExaminerExamQuestions(id, { items = [] }) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);
    if (exam.isPublished && hasAnyAttemptStarted(id)) {
      throw makeError(409, 'ExamLocked', 'Cannot modify questions after attempts have started.');
    }

    exam.questions = items.map((i) => ({
      questionId: i.questionId,
      marks: Number(i.marks),
    }));
    exam.rowVersion += 1;

    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId: exam.examId,
      at: new Date().toISOString(),
      action: ExamAuditAction.ExamUpdated,
      details: `Updated question paper (${exam.questions.length} questions)`,
    });

    return this.getExaminerExam(id);
  },

  async getExaminerExamCandidates(id, { search = '', page = 1, pageSize = 10 } = {}) {
    await delay(150, 300);
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);
    const { live, scripts } = getExamAttempts(id);
    const q = search.trim().toLowerCase();

    const rows = exam.enrolledCandidateIds
      .map((cid) => {
        const u = mockUsers.find((x) => x.id === cid);
        if (!u) return null;
        const liveAtt = live.find((a) => a.candidateId === cid);
        const scriptAtt = scripts.find((s) => s.candidateId === cid);
        let state = 'Enrolled';
        if (scriptAtt || liveAtt?.status === AttemptStatus.Submitted) state = 'Submitted';
        else if (liveAtt) state = 'Started';
        return {
          candidateId: u.id,
          fullName: u.fullName,
          email: u.email,
          state,
        };
      })
      .filter(Boolean)
      .filter((r) => !q || r.fullName.toLowerCase().includes(q) || r.email.toLowerCase().includes(q));

    const startIdx = (Math.max(1, page) - 1) * pageSize;
    return {
      items: rows.slice(startIdx, startIdx + pageSize),
      total: rows.length,
      page,
      pageSize,
    };
  },

  async lookupExaminerCandidates(id, search = '') {
    await delay(120, 250);
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);
    const enrolledSet = new Set(exam.enrolledCandidateIds);
    const q = search.trim().toLowerCase();

    return mockUsers
      .filter(
        (u) =>
          u.role === Role.Candidate &&
          u.isActive !== false &&
          !enrolledSet.has(u.id) &&
          (!q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
      )
      .slice(0, 20)
      .map((u) => ({
        candidateId: u.id,
        fullName: u.fullName,
        email: u.email,
      }));
  },

  async enrollExaminerCandidates(id, { candidateIds = [], emails = [] }) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);

    let enrolled = 0;
    let alreadyEnrolled = 0;
    const notFound = [];

    for (const cid of candidateIds) {
      if (exam.enrolledCandidateIds.includes(cid)) alreadyEnrolled += 1;
      else {
        exam.enrolledCandidateIds.push(cid);
        enrolled += 1;
      }
    }

    for (const email of emails) {
      const u = mockUsers.find(
        (x) => x.role === Role.Candidate && x.email.toLowerCase() === email.trim().toLowerCase()
      );
      if (!u) {
        notFound.push(email);
      } else if (exam.enrolledCandidateIds.includes(u.id)) {
        alreadyEnrolled += 1;
      } else {
        exam.enrolledCandidateIds.push(u.id);
        enrolled += 1;
      }
    }

    if (enrolled > 0) {
      examinerAuditSeed.unshift({
        id: `eaud-${Date.now()}`,
        examId: exam.examId,
        at: new Date().toISOString(),
        action: ExamAuditAction.CandidatesEnrolled,
        details: `Enrolled ${enrolled} candidate(s)`,
      });
    }

    return { enrolled, alreadyEnrolled, notFound };
  },

  async removeExaminerCandidate(id, candidateId) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);
    const { live, scripts } = getExamAttempts(id);
    if (
      live.some((a) => a.candidateId === candidateId) ||
      scripts.some((s) => s.candidateId === candidateId)
    ) {
      throw makeError(409, 'AttemptStarted', 'Cannot remove a candidate who has already started.');
    }
    exam.enrolledCandidateIds = exam.enrolledCandidateIds.filter((cid) => cid !== candidateId);
    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId: exam.examId,
      at: new Date().toISOString(),
      action: ExamAuditAction.CandidateRemoved,
      details: `Removed candidate ${candidateId}`,
    });
  },

  async getExaminerExamReview(id) {
    await delay(150, 300);
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);
    return buildReviewChecks(exam);
  },

  async publishExaminerExam(id) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);
    const { canPublish } = buildReviewChecks(exam);
    if (!canPublish) {
      throw makeError(409, 'ChecksFailed', 'Resolve all checklist items before publishing.');
    }
    exam.isPublished = true;
    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId: exam.examId,
      at: new Date().toISOString(),
      action: ExamAuditAction.ExamPublished,
      details: `Published "${exam.title}"`,
    });
    return this.getExaminerExam(id);
  },

  async unpublishExaminerExam(id) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);
    if (hasAnyAttemptStarted(id)) {
      throw makeError(409, 'AttemptsExist', 'Cannot unpublish after candidates have started.');
    }
    exam.isPublished = false;
    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId: exam.examId,
      at: new Date().toISOString(),
      action: ExamAuditAction.ExamUnpublished,
      details: `Unpublished "${exam.title}"`,
    });
    return this.getExaminerExam(id);
  },

  async createExaminerSandbox(id) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(id, user.id);

    const attemptId = `sbx-${exam.examId}-${Date.now()}`;
    const nowMs = Date.now();
    const questions = exam.questions.map((item, idx) => {
      const q = mockAdminQuestions.find((x) => x.id === item.questionId);
      return {
        attemptQuestionId: `aq-${attemptId}-${idx + 1}`,
        order: idx + 1,
        type: q?.type || QuestionType.SingleChoice,
        text: q?.text || 'Question',
        marks: Number(item.marks),
        options: (q?.options || []).map((o) => ({ id: o.id, text: o.text })),
      };
    });

    const answers = {};
    for (const q of questions) {
      answers[q.attemptQuestionId] = {
        selectedOptionIds: [],
        writtenText: '',
        isMarkedForReview: false,
        savedAt: null,
      };
    }

    mockAttempts[attemptId] = {
      attemptId,
      examId: exam.examId,
      userId: user.id,
      examTitle: exam.title,
      isSandbox: true,
      status: AttemptStatus.InProgress,
      startedAt: new Date(nowMs).toISOString(),
      deadline: new Date(nowMs + exam.durationMinutes * 60 * 1000).toISOString(),
      totalMarks: exam.totalMarks,
      durationMinutes: exam.durationMinutes,
      lastClientSeqByQuestion: {},
      answers,
      questions,
      scratchpad: '',
      announcements: [],
      incidents: [],
    };

    return { attemptId };
  },

  async getExaminerExamAudit(id, { page = 1, pageSize = 15 } = {}) {
    await delay(150, 300);
    const user = requireExaminer();
    requireOwnExam(id, user.id);
    const list = examinerAuditSeed.filter((a) => a.examId === id);
    const startIdx = (page - 1) * pageSize;
    return {
      items: list.slice(startIdx, startIdx + pageSize),
      total: list.length,
      page,
      pageSize,
    };
  },

  async getExaminerMonitor(examId) {
    await delay(180, 350);
    const user = requireExaminer();
    const exam = requireOwnExam(examId, user.id);
    const nowMs = Date.now();
    const status = getExamStatus(exam, nowMs);

    const attempts = examinerLiveAttemptsSeed.filter((a) => a.examId === examId);
    const participants = exam.enrolledCandidateIds.map((cid) => {
      const u = mockUsers.find((x) => x.id === cid) || { fullName: 'Candidate', email: '' };
      const att = attempts.find((a) => a.candidateId === cid);
      if (!att) {
        return {
          candidateId: cid,
          attemptId: null,
          fullName: u.fullName,
          email: u.email,
          state: ParticipantState.NotStarted,
          lastSeenAt: null,
          answered: 0,
          questionCount: exam.questions.length,
          deadline: null,
          flagCount: 0,
          incidents: [],
          maxGrantableMinutes: 0,
        };
      }

      const isSubmitted =
        att.status === AttemptStatus.Submitted || att.status === AttemptStatus.AutoSubmitted;
      const isOnline =
        !isSubmitted && nowMs - Date.parse(att.lastSeenAt) <= 45000;
      const state = isSubmitted
        ? att.status
        : isOnline
        ? ParticipantState.Online
        : ParticipantState.Offline;

      const capMinutes = Math.floor(att.verifiedOfflineSeconds / 60);
      const maxGrantableMinutes = Math.max(0, capMinutes - att.alreadyGrantedMinutes);

      return {
        candidateId: cid,
        attemptId: att.attemptId,
        fullName: u.fullName,
        email: u.email,
        state,
        lastSeenAt: att.lastSeenAt,
        submittedAt: att.submittedAt || null,
        answered: att.answered,
        questionCount: att.questionCount,
        deadline: att.deadline,
        flagCount: (att.incidents || []).length,
        incidents: att.incidents || [],
        maxGrantableMinutes: isSubmitted ? 0 : maxGrantableMinutes,
      };
    });

    const tiles = {
      enrolled: participants.length,
      started: participants.filter((p) => p.state !== ParticipantState.NotStarted).length,
      submitted: participants.filter(
        (p) => p.state === ParticipantState.Submitted || p.state === ParticipantState.AutoSubmitted
      ).length,
      online: participants.filter((p) => p.state === ParticipantState.Online).length,
      offline: participants.filter((p) => p.state === ParticipantState.Offline).length,
    };

    const incidents = [];
    for (const att of attempts) {
      for (const inc of att.incidents || []) {
        incidents.push({
          ...inc,
          candidateName: att.candidateName,
          attemptId: att.attemptId,
        });
      }
    }
    incidents.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

    return {
      serverNow: new Date(nowMs).toISOString(),
      examTitle: exam.title,
      status,
      endAt: exam.endAt,
      tiles,
      participants,
      announcements: examinerAnnouncementsSeed[examId] || [],
      incidents,
    };
  },

  async sendExaminerAnnouncement(examId, { message }) {
    await delay();
    const user = requireExaminer();
    requireOwnExam(examId, user.id);
    const trimmed = (message || '').trim();
    if (!trimmed || trimmed.length > 500) {
      throw makeError(400, 'ValidationError', 'Announcement must be between 1 and 500 characters.');
    }

    const activeCount = examinerLiveAttemptsSeed.filter(
      (a) => a.examId === examId && a.status === AttemptStatus.InProgress
    ).length;

    const item = {
      id: `ann-ex-${Date.now()}`,
      message: trimmed,
      createdAt: new Date().toISOString(),
      receivedCount: activeCount,
      recipientCount: activeCount,
    };

    if (!examinerAnnouncementsSeed[examId]) examinerAnnouncementsSeed[examId] = [];
    examinerAnnouncementsSeed[examId].unshift(item);

    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId,
      at: item.createdAt,
      action: ExamAuditAction.AnnouncementSent,
      details: `Announcement sent: "${trimmed.slice(0, 60)}"`,
    });

    return item;
  },

  async getTimeGrantInfo(attemptId) {
    await delay(150, 280);
    requireExaminer();
    const att = examinerLiveAttemptsSeed.find((a) => a.attemptId === attemptId);
    if (!att) throw makeError(404, 'NotFound', 'Attempt not found');
    const policyCapMinutes = Math.floor(att.verifiedOfflineSeconds / 60);
    const maxGrantableMinutes = Math.max(0, policyCapMinutes - att.alreadyGrantedMinutes);
    return {
      candidateName: att.candidateName,
      verifiedOfflineSeconds: att.verifiedOfflineSeconds,
      alreadyGrantedMinutes: att.alreadyGrantedMinutes,
      maxGrantableMinutes,
      policyCapMinutes,
    };
  },

  async extendAttemptTime(attemptId, { minutes, reason }) {
    await delay();
    requireExaminer();
    const att = examinerLiveAttemptsSeed.find((a) => a.attemptId === attemptId);
    if (!att) throw makeError(404, 'NotFound', 'Attempt not found');
    if (att.status !== AttemptStatus.InProgress) {
      throw makeError(409, 'AttemptClosed', 'Attempt is already submitted.');
    }
    const mins = Number(minutes);
    const policyCapMinutes = Math.floor(att.verifiedOfflineSeconds / 60);
    const maxGrantable = Math.max(0, policyCapMinutes - att.alreadyGrantedMinutes);
    if (mins < 1 || mins > maxGrantable) {
      throw makeError(
        409,
        'ExceedsVerifiedOffline',
        `Cannot grant more than ${maxGrantable} minute(s) based on verified offline duration.`
      );
    }
    if (!reason || reason.trim().length < 10) {
      throw makeError(400, 'ValidationError', 'Reason must be at least 10 characters.');
    }

    const newDeadline = new Date(Date.parse(att.deadline) + mins * 60 * 1000).toISOString();
    att.deadline = newDeadline;
    att.alreadyGrantedMinutes += mins;

    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId: att.examId,
      at: new Date().toISOString(),
      action: ExamAuditAction.TimeGranted,
      details: `Granted +${mins} min to ${att.candidateName}: ${reason.trim()}`,
    });

    return { newDeadline };
  },

  async getExaminerGradingQueue(examId, { tab = GradingTab.NeedsGrading, search = '', page = 1, pageSize = 10 } = {}) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(examId, user.id);
    const prefs = mockPreferencesByUser[user.id] || PreferencesDefaults;
    const blind = !!prefs.blindGrading;

    const scripts = examinerScriptsSeed.filter((s) => s.examId === examId);
    const disputedAttemptIds = new Set(
      examinerDisputesSeed
        .filter((d) => d.examId === examId && d.status === DisputeStatus.Open)
        .map((d) => d.attemptId)
    );

    const mapped = scripts.map((s, idx) => {
      const sc = computeScriptScores(s);
      const label = blind ? `Candidate #${idx + 1}` : s.candidateName;
      return {
        attemptId: s.attemptId,
        candidateLabel: label,
        email: blind ? 'Hidden (Blind grading)' : s.email,
        submittedAt: s.submittedAt,
        autoScore: sc.autoScore,
        autoMax: sc.autoMax,
        mcqCorrect: sc.mcqCorrect,
        mcqTotal: sc.mcqTotal,
        writtenPending: sc.writtenPending,
        writtenGraded: sc.writtenGraded,
        writtenTotal: sc.writtenTotal,
        totalScore: sc.totalScore,
        totalMarks: sc.totalMarks,
        isGraded: s.isGraded,
        hasDispute: disputedAttemptIds.has(s.attemptId),
      };
    });

    const counts = {
      NeedsGrading: mapped.filter((m) => !m.isGraded).length,
      All: mapped.length,
      Disputed: mapped.filter((m) => m.hasDispute).length,
    };

    const q = search.trim().toLowerCase();
    const filtered = mapped.filter((m) => {
      if (tab === GradingTab.NeedsGrading && m.isGraded) return false;
      if (tab === GradingTab.Disputed && !m.hasDispute) return false;
      if (q && !m.candidateLabel.toLowerCase().includes(q) && !m.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const nextUngraded = mapped.find((m) => !m.isGraded)?.attemptId || null;
    const avgAuto =
      mapped.length > 0
        ? mapped.reduce((s, m) => s + m.autoScore, 0) / mapped.length
        : 0;

    const startIdx = (Math.max(1, page) - 1) * pageSize;
    return {
      examTitle: exam.title,
      tiles: {
        totalSubmissions: mapped.length,
        fullyGraded: mapped.filter((m) => m.isGraded).length,
        pendingWritten: mapped.filter((m) => !m.isGraded).length,
        avgAutoScore: Number(avgAuto.toFixed(1)),
        autoMax: mapped[0]?.autoMax || 0,
      },
      counts,
      items: filtered.slice(startIdx, startIdx + pageSize),
      total: filtered.length,
      nextUngradedAttemptId: nextUngraded,
      page,
      pageSize,
    };
  },

  async getExaminerScript(attemptId) {
    await delay(180, 350);
    const user = requireExaminer();
    const script = examinerScriptsSeed.find((s) => s.attemptId === attemptId);
    if (!script) throw makeError(404, 'NotFound', 'Script not found');
    const exam = requireOwnExam(script.examId, user.id);
    const prefs = mockPreferencesByUser[user.id] || PreferencesDefaults;
    const blind = !!prefs.blindGrading;

    const examScripts = examinerScriptsSeed.filter((s) => s.examId === exam.examId);
    const idx = examScripts.findIndex((s) => s.attemptId === attemptId);
    const nextUngraded = examScripts.find((s) => !s.isGraded && s.attemptId !== attemptId)?.attemptId || null;
    const sc = computeScriptScores(script);

    const questions = script.questions.map((sq) => {
      const bankQ = mockAdminQuestions.find((x) => x.id === sq.questionId);
      const options = (bankQ?.options || []).map((o) => ({
        id: o.id,
        text: o.text,
        isCorrect: !!o.isCorrect,
        selected: (sq.selectedOptionIds || []).includes(o.id),
      }));
      return {
        attemptQuestionId: sq.attemptQuestionId,
        order: sq.order,
        type: sq.type,
        text: sq.text,
        marks: sq.marks,
        isAutoGraded: sq.isAutoGraded,
        options,
        writtenText: sq.writtenText || '',
        wordCount: sq.writtenText ? sq.writtenText.trim().split(/\s+/).length : 0,
        modelAnswer: sq.modelAnswer || '',
        awardedMarks: sq.awardedMarks,
        feedback: sq.feedback || '',
        state: sq.state,
      };
    });

    return {
      attemptId: script.attemptId,
      examId: exam.examId,
      examTitle: exam.title,
      candidateLabel: blind ? `Candidate #${idx + 1}` : script.candidateName,
      submittedAt: script.submittedAt,
      status: script.status,
      autoScore: sc.autoScore,
      writtenScore: sc.writtenScore,
      totalMarks: sc.totalMarks,
      isGraded: script.isGraded,
      resultsPublished: exam.resultsPublished,
      nextUngradedAttemptId: nextUngraded,
      questions,
      signals: script.signals || [],
    };
  },

  async gradeExaminerQuestion(attemptId, attemptQuestionId, { awardedMarks, feedback }) {
    await delay(200, 380);
    const user = requireExaminer();
    const script = examinerScriptsSeed.find((s) => s.attemptId === attemptId);
    if (!script) throw makeError(404, 'NotFound', 'Script not found');
    const exam = requireOwnExam(script.examId, user.id);
    if (exam.resultsPublished) {
      throw makeError(409, 'ResultsPublished', 'Results are published. Resolve disputes instead.');
    }
    const q = script.questions.find((x) => x.attemptQuestionId === attemptQuestionId);
    if (!q) throw makeError(404, 'NotFound', 'Question not found');

    const val = Number(awardedMarks);
    if (Number.isNaN(val) || val < 0 || val > q.marks || Math.round(val * 2) !== val * 2) {
      throw makeError(400, 'ValidationError', `Marks must be between 0 and ${q.marks} in 0.5 steps.`);
    }

    q.awardedMarks = val;
    q.feedback = (feedback || '').trim();
    q.state = val === 0 ? 'Zero' : 'Graded';

    const sc = computeScriptScores(script);
    return {
      awardedMarks: q.awardedMarks,
      writtenScore: sc.writtenScore,
      total: sc.totalScore,
    };
  },

  async finalizeExaminerScript(attemptId) {
    await delay();
    const user = requireExaminer();
    const script = examinerScriptsSeed.find((s) => s.attemptId === attemptId);
    if (!script) throw makeError(404, 'NotFound', 'Script not found');
    const exam = requireOwnExam(script.examId, user.id);

    const sc = computeScriptScores(script);
    if (sc.writtenPending > 0) {
      throw makeError(409, 'WrittenPending', 'All written questions must be graded before finalizing.');
    }
    script.isGraded = true;

    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId: exam.examId,
      at: new Date().toISOString(),
      action: ExamAuditAction.GradingFinalized,
      details: `Finalized grading for ${script.candidateName}`,
    });

    const nextUngraded =
      examinerScriptsSeed.find((s) => s.examId === exam.examId && !s.isGraded)?.attemptId || null;

    return {
      score: sc.totalScore,
      isGraded: true,
      nextUngradedAttemptId: nextUngraded,
    };
  },

  async getExaminerResultsSummary(examId) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(examId, user.id);
    const scripts = examinerScriptsSeed.filter((s) => s.examId === examId);
    const status = getExamStatus(exam, Date.now());

    const scored = scripts.map((s) => {
      const sc = computeScriptScores(s);
      const pct = sc.totalMarks > 0 ? (sc.totalScore / sc.totalMarks) * 100 : 0;
      return {
        attemptId: s.attemptId,
        name: s.candidateName,
        score: sc.totalScore,
        totalMarks: sc.totalMarks,
        pct,
        passed: pct >= exam.passPercentage,
        isGraded: s.isGraded,
        signals: s.signals || [],
      };
    });

    const pendingCount = scored.filter((s) => !s.isGraded).length;
    const avgPct =
      scored.length > 0 ? scored.reduce((a, b) => a + b.pct, 0) / scored.length : 0;
    const avgMarks =
      scored.length > 0 ? scored.reduce((a, b) => a + b.score, 0) / scored.length : 0;

    const sortedPct = [...scored].sort((a, b) => a.pct - b.pct);
    const medianPct =
      sortedPct.length === 0
        ? 0
        : sortedPct.length % 2 === 1
        ? sortedPct[Math.floor(sortedPct.length / 2)].pct
        : (sortedPct[sortedPct.length / 2 - 1].pct + sortedPct[sortedPct.length / 2].pct) / 2;

    const highest = sortedPct.length > 0 ? sortedPct[sortedPct.length - 1] : null;
    const lowest = sortedPct.length > 0 ? sortedPct[0] : null;
    const passCount = scored.filter((s) => s.passed).length;
    const failCount = scored.length - passCount;

    const bands = [
      { from: 0, to: 20, passing: 0, failing: 0 },
      { from: 21, to: 40, passing: 0, failing: 0 },
      { from: 41, to: 60, passing: 0, failing: 0 },
      { from: 61, to: 80, passing: 0, failing: 0 },
      { from: 81, to: 100, passing: 0, failing: 0 },
    ];
    for (const s of scored) {
      const band = bands.find((b) => s.pct >= b.from && s.pct <= b.to) || bands[0];
      if (s.passed) band.passing += 1;
      else band.failing += 1;
    }

    const variance =
      scored.length > 0
        ? scored.reduce((acc, s) => acc + Math.pow(s.score - avgMarks, 2), 0) / scored.length
        : 0;

    const openDisputes = examinerDisputesSeed.filter(
      (d) => d.examId === examId && d.status === DisputeStatus.Open
    ).length;

    const writtenTotal = scripts.reduce(
      (acc, s) => acc + s.questions.filter((q) => q.type === QuestionType.Written).length,
      0
    );
    const writtenGraded = scripts.reduce(
      (acc, s) =>
        acc +
        s.questions.filter(
          (q) => q.type === QuestionType.Written && q.awardedMarks !== null && q.awardedMarks !== undefined
        ).length,
      0
    );
    const objectiveAutoGraded = scripts.reduce(
      (acc, s) => acc + s.questions.filter((q) => q.type !== QuestionType.Written).length,
      0
    );

    const totalSignals = scored.reduce(
      (acc, s) => acc + s.signals.reduce((x, y) => x + y.count, 0),
      0
    );
    const attemptsWithSignals = scored.filter((s) => s.signals.length > 0).length;

    const publishBlockReason =
      scored.length === 0
        ? 'No submitted attempts to publish'
        : pendingCount > 0
        ? `${pendingCount} script(s) still need written grading`
        : null;

    return {
      title: exam.title,
      status,
      concludedAt: exam.endAt,
      resultsPublishedAt: exam.resultsPublishedAt,
      resultsPublished: exam.resultsPublished,
      disputeWindowHours: exam.disputeWindowHours,
      canPublish: !exam.resultsPublished && !publishBlockReason,
      canRecall: exam.resultsPublished && openDisputes === 0,
      publishBlockReason,
      tiles: {
        attempts: scored.length,
        enrolled: exam.enrolledCandidateIds.length,
        averagePercent: Number(avgPct.toFixed(1)),
        averageMarks: Number(avgMarks.toFixed(1)),
        totalMarks: exam.totalMarks,
        medianPercent: Number(medianPct.toFixed(1)),
        highest: highest
          ? { label: highest.name, percent: Number(highest.pct.toFixed(1)), marks: highest.score }
          : null,
        lowest: lowest
          ? { label: lowest.name, percent: Number(lowest.pct.toFixed(1)), marks: lowest.score }
          : null,
        passRate: scored.length > 0 ? Number(((passCount / scored.length) * 100).toFixed(1)) : 0,
        passCount,
        failCount,
        passPercentage: exam.passPercentage,
      },
      histogram: bands,
      stdDevMarks: Number(Math.sqrt(variance).toFixed(2)),
      grading: {
        objectiveAutoGraded,
        writtenGraded,
        writtenTotal,
        lastGradedBy: user.fullName,
        lastGradedAt: new Date().toISOString(),
      },
      signals: { total: totalSignals, attemptsWithSignals },
      openDisputes,
    };
  },

  async getExaminerResultsCandidates(examId, { search = '', filter = 'All', page = 1, pageSize = 10 } = {}) {
    await delay(150, 300);
    const user = requireExaminer();
    const exam = requireOwnExam(examId, user.id);
    const scripts = examinerScriptsSeed.filter((s) => s.examId === examId);

    const ranked = scripts
      .map((s) => {
        const sc = computeScriptScores(s);
        const pct = sc.totalMarks > 0 ? (sc.totalScore / sc.totalMarks) * 100 : 0;
        const flagCount = (s.signals || []).reduce((a, b) => a + b.count, 0);
        return {
          attemptId: s.attemptId,
          fullName: s.candidateName,
          email: s.email,
          score: sc.totalScore,
          totalMarks: sc.totalMarks,
          percentage: Number(pct.toFixed(1)),
          passed: pct >= exam.passPercentage,
          flagCount,
          signals: s.signals || [],
        };
      })
      .sort((a, b) => b.score - a.score)
      .map((item, idx, arr) => ({
        ...item,
        rank: idx + 1,
        percentile: arr.length > 1 ? Math.round(((arr.length - 1 - idx) / (arr.length - 1)) * 100) : 100,
      }));

    const q = search.trim().toLowerCase();
    const filtered = ranked.filter((r) => {
      if (filter === 'Passed' && !r.passed) return false;
      if (filter === 'Failed' && r.passed) return false;
      if (filter === 'Flagged' && r.flagCount === 0) return false;
      if (q && !r.fullName.toLowerCase().includes(q) && !r.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const startIdx = (Math.max(1, page) - 1) * pageSize;
    return {
      items: filtered.slice(startIdx, startIdx + pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  },

  async exportExaminerResultsCsv(examId) {
    await delay(200, 350);
    const { items } = await this.getExaminerResultsCandidates(examId, { pageSize: 500 });
    const header = 'Rank,Name,Email,Score,TotalMarks,Percentage,Passed,Flags';
    const rows = items.map((r) =>
      [r.rank, `"${r.fullName}"`, r.email, r.score, r.totalMarks, r.percentage, r.passed, r.flagCount].join(',')
    );
    return {
      blob: new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' }),
      filename: `results-${examId}.csv`,
    };
  },

  async exportExaminerResultsPdf(examId) {
    await delay(200, 350);
    const user = requireExaminer();
    const exam = requireOwnExam(examId, user.id);
    const pdf = `%PDF-1.4\n1 0 obj<<>>endobj\n2 0 obj<< /Length 44 >>stream\nBT /F1 12 Tf 72 720 Td (${exam.title} Summary) Tj ET\nendstream\nendobj\ntrailer<<>>\n%%EOF`;
    return {
      blob: new Blob([pdf], { type: 'application/pdf' }),
      filename: `results-${examId}.pdf`,
    };
  },

  async publishExaminerResults(examId) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(examId, user.id);
    if (exam.resultsPublished) {
      throw makeError(409, 'AlreadyPublished', 'Results are already published.');
    }
    const scripts = examinerScriptsSeed.filter((s) => s.examId === examId);
    if (scripts.some((s) => !s.isGraded)) {
      throw makeError(409, 'NotFullyGraded', 'All scripts must be fully graded before publishing.');
    }
    exam.resultsPublished = true;
    exam.resultsPublishedAt = new Date().toISOString();

    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId,
      at: exam.resultsPublishedAt,
      action: ExamAuditAction.ResultsPublished,
      details: `Published results for "${exam.title}"`,
    });
    return { resultsPublishedAt: exam.resultsPublishedAt };
  },

  async recallExaminerResults(examId) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(examId, user.id);
    const disputes = examinerDisputesSeed.filter((d) => d.examId === examId);
    if (disputes.length > 0) {
      throw makeError(409, 'DisputesFiled', 'Cannot recall results once disputes have been filed.');
    }
    exam.resultsPublished = false;
    exam.resultsPublishedAt = null;
    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId,
      at: new Date().toISOString(),
      action: ExamAuditAction.ResultsRecalled,
      details: `Recalled results for "${exam.title}"`,
    });
  },

  async getExaminerQuestionAnalytics(examId) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(examId, user.id);
    const scripts = examinerScriptsSeed.filter((s) => s.examId === examId);

    return exam.questions.map((eq, idx) => {
      const bankQ = mockAdminQuestions.find((x) => x.id === eq.questionId) || {};
      const attemptsForQ = scripts.map((s) => s.questions[idx]).filter(Boolean);
      const attempted = attemptsForQ.filter((q) =>
        q.type === QuestionType.Written
          ? Boolean(q.writtenText && q.writtenText.trim())
          : (q.selectedOptionIds || []).length > 0
      ).length;
      const skipped = Math.max(0, scripts.length - attempted);
      const avgMarks =
        attemptsForQ.length > 0
          ? attemptsForQ.reduce((a, b) => a + Number(b.awardedMarks || 0), 0) / attemptsForQ.length
          : 0;
      const correctPct = eq.marks > 0 ? (avgMarks / eq.marks) * 100 : 0;

      let observedDifficulty = ObservedDifficulty.Medium;
      if (correctPct >= 75) observedDifficulty = ObservedDifficulty.Easy;
      else if (correctPct < 40) observedDifficulty = ObservedDifficulty.Hard;

      const options = (bankQ.options || []).map((opt) => {
        const chosenCount = attemptsForQ.filter((q) =>
          (q.selectedOptionIds || []).includes(opt.id)
        ).length;
        return {
          text: opt.text,
          isCorrect: !!opt.isCorrect,
          chosenPercent: scripts.length > 0 ? Math.round((chosenCount / scripts.length) * 100) : 0,
        };
      });

      return {
        order: idx + 1,
        questionId: eq.questionId,
        text: bankQ.text || '',
        type: bankQ.type || QuestionType.SingleChoice,
        marks: eq.marks,
        attempted,
        skipped,
        correctPercent: Number(correctPct.toFixed(1)),
        averageMarks: Number(avgMarks.toFixed(1)),
        observedDifficulty,
        options,
      };
    });
  },

  async getExaminerDisputes(examId, { status = '' } = {}) {
    await delay();
    const user = requireExaminer();
    requireOwnExam(examId, user.id);
    return examinerDisputesSeed.filter(
      (d) => d.examId === examId && (!status || d.status === status)
    );
  },

  async resolveExaminerDispute(disputeId, { decision, newMarks, resolution, voidForAll }) {
    await delay();
    requireExaminer();
    const d = examinerDisputesSeed.find((x) => x.id === disputeId);
    if (!d) throw makeError(404, 'NotFound', 'Dispute not found');
    if (d.status !== DisputeStatus.Open) {
      throw makeError(409, 'AlreadyResolved', 'This dispute has already been resolved.');
    }
    if (!resolution || resolution.trim().length < 10) {
      throw makeError(400, 'ValidationError', 'Resolution message must be at least 10 characters.');
    }

    if (decision === 'Accept') {
      const val = Number(newMarks);
      if (Number.isNaN(val) || val < 0 || val > d.maxMarks || val === d.currentMarks) {
        throw makeError(400, 'ValidationError', 'New marks must be valid and differ from current marks.');
      }
      d.status = DisputeStatus.Accepted;
      d.currentMarks = val;
      const script = examinerScriptsSeed.find((s) => s.attemptId === d.attemptId);
      const q = script?.questions.find((x) => x.order === d.questionOrder);
      if (q) {
        q.awardedMarks = val;
        q.feedback = resolution.trim();
      }
      if (voidForAll) {
        for (const scr of examinerScriptsSeed.filter((s) => s.examId === d.examId)) {
          const sq = scr.questions.find((x) => x.order === d.questionOrder);
          if (sq) sq.awardedMarks = d.maxMarks;
        }
      }
    } else {
      d.status = DisputeStatus.Rejected;
    }

    d.resolution = resolution.trim();
    d.resolvedAt = new Date().toISOString();

    examinerAuditSeed.unshift({
      id: `eaud-${Date.now()}`,
      examId: d.examId,
      at: d.resolvedAt,
      action:
        decision === 'Accept'
          ? ExamAuditAction.DisputeAccepted
          : ExamAuditAction.DisputeRejected,
      details: `${decision}ed dispute for ${d.candidateName} Q${d.questionOrder}`,
    });

    return { ...d };
  },

  async downloadImportTemplate(name) {
    await delay(100, 200);
    requireExaminer();
    let content = '';
    let mime = 'text/csv;charset=utf-8;';
    if (name === 'questions.csv') {
      content =
        'type,text,category,difficulty,marks,options,correctOptions,modelAnswer\nSingleChoice,"What is a primary key?",Relational Databases,Easy,2,"Unique row identifier|Duplicate allowed|Temporary index",0,\nWritten,"Explain normalization to 3NF.",Relational Databases,Medium,4,,,Eliminates transitive dependencies.';
    } else if (name === 'questions.json') {
      mime = 'application/json';
      content = JSON.stringify(
        [
          {
            type: 'SingleChoice',
            text: 'Which protocol is connectionless?',
            category: 'Networks',
            difficulty: 'Easy',
            marks: 2,
            options: ['TCP', 'UDP', 'HTTP'],
            correctOptions: [1],
          },
        ],
        null,
        2
      );
    } else {
      content = 'email,fullName\nali.candidate@examshield.test,Ali Raza\nhamza.candidate@examshield.test,Hamza Khan';
    }
    return {
      blob: new Blob([content], { type: mime }),
      filename: name,
    };
  },

  async importQuestions(file, dryRun = true) {
    await delay();
    const user = requireExaminer();
    const text = await file.text();
    const isJson = file.name.toLowerCase().endsWith('.json');
    const errors = [];
    const validItems = [];

    if (!text.trim()) {
      throw makeError(400, 'EmptyFile', 'The uploaded file is empty.');
    }

    if (isJson) {
      let parsed;
      try {
        parsed = JSON.parse(text);
        if (!Array.isArray(parsed)) throw new Error('Expected JSON array');
      } catch {
        throw makeError(400, 'InvalidJson', 'File is not a valid JSON array of questions.');
      }
      parsed.forEach((row, i) => {
        const rowNum = i + 1;
        if (!row.text || String(row.text).trim().length < 5) {
          errors.push({ row: rowNum, field: 'text', value: row.text || '', message: 'Prompt must be at least 5 characters.' });
        } else if (!['SingleChoice', 'MultiSelect', 'Written'].includes(row.type)) {
          errors.push({ row: rowNum, field: 'type', value: row.type || '', message: 'Type must be SingleChoice, MultiSelect, or Written.' });
        } else {
          validItems.push({ row: rowNum, ...row });
        }
      });
    } else {
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        throw makeError(400, 'InvalidCsv', 'CSV must include a header row and at least one data row.');
      }
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      if (!headers.includes('type') || !headers.includes('text')) {
        throw makeError(400, 'InvalidColumns', 'Missing required columns: type, text.');
      }
      for (let i = 1; i < lines.length; i += 1) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        const rowObj = {};
        headers.forEach((h, idx) => {
          rowObj[h] = cols[idx] || '';
        });
        if (!rowObj.text || rowObj.text.length < 5) {
          errors.push({ row: i + 1, field: 'text', value: rowObj.text || '', message: 'Prompt must be at least 5 characters.' });
        } else if (!['SingleChoice', 'MultiSelect', 'Written'].includes(rowObj.type)) {
          errors.push({ row: i + 1, field: 'type', value: rowObj.type || '', message: 'Type must be SingleChoice, MultiSelect, or Written.' });
        } else {
          validItems.push({
            row: i + 1,
            type: rowObj.type,
            text: rowObj.text,
            category: rowObj.category || 'Relational Databases',
            difficulty: rowObj.difficulty || 'Medium',
            marks: Number(rowObj.marks) || 2,
          });
        }
      }
    }

    if (!dryRun && validItems.length > 0) {
      for (const v of validItems) {
        const num = String(450 + mockAdminQuestions.length).padStart(4, '0');
        mockAdminQuestions.unshift({
          id: `Q-${num}`,
          type: v.type,
          text: v.text,
          category: v.category || 'Relational Databases',
          difficulty: v.difficulty || 'Medium',
          marks: Number(v.marks) || 2,
          createdByName: user.fullName,
          usedInExams: 0,
          options:
            v.type === 'Written'
              ? []
              : [
                  { id: `Q-${num}-opt-1`, text: 'Option A', isCorrect: true },
                  { id: `Q-${num}-opt-2`, text: 'Option B', isCorrect: false },
                ],
          markingScheme: v.modelAnswer || '',
          rowVersion: 1,
        });
      }
    }

    return {
      fileName: file.name,
      sizeBytes: file.size,
      totalRows: validItems.length + errors.length,
      validRows: validItems.length,
      errors,
      preview: validItems.slice(0, 5),
      imported: dryRun ? 0 : validItems.length,
    };
  },

  async importCandidates(file, examId, dryRun = true) {
    await delay();
    const user = requireExaminer();
    const exam = requireOwnExam(examId, user.id);
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) {
      throw makeError(400, 'InvalidCsv', 'CSV must contain a header row and at least one candidate.');
    }
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    if (!headers.includes('email')) {
      throw makeError(400, 'InvalidColumns', 'Missing required column: email.');
    }

    const errors = [];
    const validRows = [];
    for (let i = 1; i < lines.length; i += 1) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const email = cols[headers.indexOf('email')] || '';
      const candidate = mockUsers.find(
        (u) => u.role === Role.Candidate && u.email.toLowerCase() === email.toLowerCase()
      );
      if (!candidate) {
        errors.push({
          row: i + 1,
          field: 'email',
          value: email,
          message: 'No existing candidate account matches this email.',
        });
      } else {
        validRows.push({
          row: i + 1,
          candidateId: candidate.id,
          email: candidate.email,
          fullName: candidate.fullName,
        });
      }
    }

    if (!dryRun && validRows.length > 0) {
      for (const r of validRows) {
        if (!exam.enrolledCandidateIds.includes(r.candidateId)) {
          exam.enrolledCandidateIds.push(r.candidateId);
        }
      }
    }

    return {
      fileName: file.name,
      sizeBytes: file.size,
      totalRows: validRows.length + errors.length,
      validRows: validRows.length,
      errors,
      preview: validRows.slice(0, 5),
      imported: dryRun ? 0 : validRows.length,
    };
  },
};
