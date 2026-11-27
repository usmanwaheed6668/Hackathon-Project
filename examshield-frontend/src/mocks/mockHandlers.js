import { delay } from './delay';
import { examinerMockHandlers } from './examinerMockHandlers';
import {
  mockAdminAuditLogs,
  mockAdminDraftExams,
  mockAdminQuestions,
  mockAttempts,
  mockAuditByAttempt,
  mockDisputes,
  mockExams,
  mockPreferencesByUser,
  mockQuestionCategories,
  mockResultsByAttempt,
  mockUsers,
  mockVerifyReports,
} from './mockDb';
import {
  AdminAuditAction,
  AttemptStatus,
  DisputeStatus,
  ExamStatus,
  PreferencesDefaults,
  Role,
} from '../utils/constants';
import { evaluatePasswordStrength } from '../hooks/usePasswordStrength';
import { storage } from '../utils/storage';

function makeError(status, code, message, errors = null) {
  const err = new Error(message);
  err.normalized = { status, code, message, errors };
  return err;
}

function getCurrentMockUser() {
  const token = storage.getRaw('es_token');
  if (!token || !token.startsWith('mock-jwt-')) return null;
  const userId = token.replace('mock-jwt-', '');
  return mockUsers.find((u) => u.id === userId) || null;
}

function requireUser() {
  const user = getCurrentMockUser();
  if (!user) throw makeError(401, 'Unauthorized', 'Session expired');
  return user;
}

function countAnswered(attempt) {
  if (!attempt || !attempt.answers) return 0;
  return Object.values(attempt.answers).filter(
    (a) => (a.selectedOptionIds && a.selectedOptionIds.length > 0) || (a.writtenText && a.writtenText.trim().length > 0)
  ).length;
}

function buildExamItem(exam, userId, nowMs) {
  const startMs = Date.parse(exam.startAt);
  const endMs = Date.parse(exam.endAt);
  const userAttempt = Object.values(mockAttempts).find(
    (a) => a.examId === exam.examId && a.userId === userId && !a.isSandbox
  );

  let remainingSeconds = null;
  let answeredCount = 0;
  if (userAttempt) {
    remainingSeconds = Math.max(0, Math.floor((Date.parse(userAttempt.deadline) - nowMs) / 1000));
    answeredCount = countAnswered(userAttempt);
  }

  let accessMessage = 'Open now';
  if (nowMs < startMs) {
    accessMessage = 'Not yet open';
  } else if (userAttempt?.status === AttemptStatus.InProgress) {
    accessMessage = 'Resume';
  } else if (userAttempt && userAttempt.status !== AttemptStatus.InProgress) {
    accessMessage = exam.resultsPublished ? 'View result' : 'Result pending';
  } else if (nowMs >= endMs) {
    accessMessage = exam.resultsPublished ? 'View result' : 'Closed';
  }

  return {
    examId: exam.examId,
    title: exam.title,
    examinerName: exam.examinerName,
    startAt: exam.startAt,
    endAt: exam.endAt,
    durationMinutes: exam.durationMinutes,
    totalMarks: exam.totalMarks,
    attemptId: userAttempt ? userAttempt.attemptId : null,
    attemptStatus: userAttempt ? userAttempt.status : null,
    remainingSeconds,
    answeredCount,
    questionCount: exam.questionCount,
    resultsPublished: exam.resultsPublished,
    accessMessage,
  };
}

export const mockHandlers = {
  async login({ email, password }) {
    await delay();
    const normalizedEmail = (email || '').trim().toLowerCase();
    const user = mockUsers.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user || password !== 'Demo@123') {
      throw makeError(401, 'InvalidCredentials', 'Invalid email or password');
    }
    if (user.isActive === false) {
      throw makeError(401, 'AccountDisabled', 'Account disabled');
    }
    user.lastLoginAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 180 * 60 * 1000).toISOString();
    return {
      token: `mock-jwt-${user.id}`,
      expiresAt,
      mustChangePassword: !!user.mustChangePassword,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    };
  },

  async me() {
    await delay(150, 300);
    const user = requireUser();
    return { ...user };
  },

  async getMyExams() {
    await delay();
    const user = requireUser();
    const nowMs = Date.now();
    const serverNow = new Date(nowMs).toISOString();

    const enrolled = mockExams.filter((e) => e.enrolledUserIds.includes(user.id));
    const available = [];
    const upcoming = [];
    const completed = [];

    for (const exam of enrolled) {
      const item = buildExamItem(exam, user.id, nowMs);
      const startMs = Date.parse(exam.startAt);
      const endMs = Date.parse(exam.endAt);

      if (
        item.attemptStatus === AttemptStatus.Submitted ||
        item.attemptStatus === AttemptStatus.AutoSubmitted ||
        nowMs >= endMs
      ) {
        completed.push(item);
      } else if (nowMs < startMs) {
        upcoming.push(item);
      } else if (nowMs >= startMs && nowMs < endMs && (!item.attemptStatus || item.attemptStatus === AttemptStatus.InProgress)) {
        available.push(item);
      }
    }

    return { serverNow, available, upcoming, completed };
  },

  async getExamDetail(examId) {
    await delay();
    const user = requireUser();
    const exam = mockExams.find((e) => e.examId === examId && e.enrolledUserIds.includes(user.id));
    if (!exam) throw makeError(404, 'NotFound', 'Exam not found');
    const item = buildExamItem(exam, user.id, Date.now());
    return {
      ...item,
      serverNow: new Date().toISOString(),
      instructions: exam.instructions,
      questionCount: exam.questionCount,
      passPercentage: exam.passPercentage,
      multiSelectScoring: exam.multiSelectScoring || 'PartialWithPenalty',
    };
  },

  async startExam(examId) {
    await delay();
    const user = requireUser();
    const exam = mockExams.find((e) => e.examId === examId && e.enrolledUserIds.includes(user.id));
    if (!exam) throw makeError(404, 'NotFound', 'Exam not found');

    const nowMs = Date.now();
    const startMs = Date.parse(exam.startAt);
    const endMs = Date.parse(exam.endAt);

    const existing = Object.values(mockAttempts).find(
      (a) => a.examId === exam.examId && a.userId === user.id && !a.isSandbox
    );

    if (existing) {
      if (existing.status !== AttemptStatus.InProgress) {
        throw makeError(409, 'AlreadySubmitted', 'You have already submitted an attempt for this exam.');
      }
      return { attemptId: existing.attemptId };
    }

    if (nowMs < startMs) {
      throw makeError(400, 'NotYetOpen', 'This exam has not opened yet.');
    }
    if (nowMs >= endMs) {
      throw makeError(400, 'Closed', 'The examination window has closed.');
    }

    const attemptId = `att-${user.id}-${exam.examId}-${Date.now()}`;
    const deadlineMs = Math.min(nowMs + exam.durationMinutes * 60 * 1000, endMs);
    const questions = exam.questions.map((q, idx) => ({
      attemptQuestionId: `aq-${attemptId}-${idx + 1}`,
      order: q.order,
      type: q.type,
      text: q.text,
      marks: q.marks,
      options: q.options,
    }));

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
      isSandbox: false,
      status: AttemptStatus.InProgress,
      startedAt: new Date(nowMs).toISOString(),
      deadline: new Date(deadlineMs).toISOString(),
      totalMarks: exam.totalMarks,
      durationMinutes: exam.durationMinutes,
      lastClientSeqByQuestion: {},
      answers,
      questions,
      scratchpad: '',
      announcements: [
        {
          id: `ann-${exam.examId}-init`,
          message: 'Ensure you review all flagged questions before final submission.',
          createdAt: new Date(nowMs - 5 * 60 * 1000).toISOString(),
        },
      ],
      incidents: [],
    };

    return { attemptId };
  },

  async getAttempt(attemptId) {
    await delay();
    const user = requireUser();
    const att = mockAttempts[attemptId];
    if (!att || att.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Attempt not found');
    }

    const nowMs = Date.now();
    if (att.status === AttemptStatus.InProgress && nowMs > Date.parse(att.deadline)) {
      att.status = AttemptStatus.AutoSubmitted;
      att.submittedAt = att.deadline;
    }

    return {
      attemptId: att.attemptId,
      examId: att.examId,
      examTitle: att.examTitle,
      isSandbox: !!att.isSandbox,
      status: att.status,
      startedAt: att.startedAt,
      submittedAt: att.submittedAt || null,
      durationMinutes: att.durationMinutes || 30,
      serverNow: new Date(nowMs).toISOString(),
      deadline: att.deadline,
      totalMarks: att.totalMarks,
      questions: (att.questions || []).map((q) => ({
        ...q,
        answer: att.answers[q.attemptQuestionId] || {
          selectedOptionIds: [],
          writtenText: '',
          isMarkedForReview: false,
          savedAt: null,
        },
      })),
      scratchpad: att.scratchpad || '',
      announcements: att.announcements || [],
    };
  },

  async saveAnswer(attemptId, attemptQuestionId, payload) {
    await delay(200, 450);
    const user = requireUser();
    const att = mockAttempts[attemptId];
    if (!att || att.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Attempt not found');
    }

    const nowMs = Date.now();
    if (att.status !== AttemptStatus.InProgress || nowMs > Date.parse(att.deadline)) {
      if (att.status === AttemptStatus.InProgress) {
        att.status = AttemptStatus.AutoSubmitted;
        att.submittedAt = att.deadline;
      }
      throw makeError(409, 'AttemptClosed', 'The time limit for this attempt has passed.');
    }

    const storedSeq = att.lastClientSeqByQuestion[attemptQuestionId] || 0;
    if (payload.clientSeq <= storedSeq) {
      return {
        savedAt: att.answers[attemptQuestionId]?.savedAt || new Date(nowMs).toISOString(),
        clientSeq: storedSeq,
      };
    }

    const savedAt = new Date(nowMs).toISOString();
    att.lastClientSeqByQuestion[attemptQuestionId] = payload.clientSeq;
    att.answers[attemptQuestionId] = {
      selectedOptionIds: payload.selectedOptionIds || [],
      writtenText: payload.writtenText || '',
      isMarkedForReview: !!payload.isMarkedForReview,
      savedAt,
    };

    return { savedAt, clientSeq: payload.clientSeq };
  },

  async syncAttempt(attemptId, { answers = [], incidents = [] }) {
    await delay(250, 500);
    const user = requireUser();
    const att = mockAttempts[attemptId];
    if (!att || att.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Attempt not found');
    }

    const nowMs = Date.now();
    const deadlineMs = Date.parse(att.deadline);
    if (att.status === AttemptStatus.InProgress && nowMs > deadlineMs) {
      att.status = AttemptStatus.AutoSubmitted;
      att.submittedAt = att.deadline;
    }

    const accepted = [];
    const rejected = [];

    for (const item of answers) {
      if (att.status !== AttemptStatus.InProgress || nowMs > deadlineMs) {
        rejected.push({ attemptQuestionId: item.attemptQuestionId, reason: 'AttemptClosed' });
        continue;
      }
      const storedSeq = att.lastClientSeqByQuestion[item.attemptQuestionId] || 0;
      if (item.clientSeq > storedSeq) {
        att.lastClientSeqByQuestion[item.attemptQuestionId] = item.clientSeq;
        att.answers[item.attemptQuestionId] = {
          selectedOptionIds: item.selectedOptionIds || [],
          writtenText: item.writtenText || '',
          isMarkedForReview: !!item.isMarkedForReview,
          savedAt: new Date(nowMs).toISOString(),
        };
      }
      accepted.push(item.attemptQuestionId);
    }

    for (const inc of incidents) {
      att.incidents.push({ ...inc, occurredAt: new Date(nowMs).toISOString() });
    }

    return {
      accepted,
      rejected,
      serverNow: new Date(nowMs).toISOString(),
      deadline: att.deadline,
      status: att.status,
    };
  },

  async heartbeat(attemptId, lastAnnouncementId) {
    await delay(120, 280);
    const user = requireUser();
    const att = mockAttempts[attemptId];
    if (!att || att.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Attempt not found');
    }
    const nowMs = Date.now();
    if (att.status === AttemptStatus.InProgress && nowMs > Date.parse(att.deadline)) {
      att.status = AttemptStatus.AutoSubmitted;
      att.submittedAt = att.deadline;
    }
    const allAnns = att.announcements || [];
    let newAnns = allAnns;
    if (lastAnnouncementId) {
      const idx = allAnns.findIndex((a) => a.id === lastAnnouncementId);
      if (idx >= 0) newAnns = allAnns.slice(idx + 1);
    }
    return {
      serverNow: new Date(nowMs).toISOString(),
      deadline: att.deadline,
      status: att.status,
      announcements: newAnns,
    };
  },

  async postIncident(attemptId, { type, details }) {
    await delay(100, 200);
    const user = requireUser();
    const att = mockAttempts[attemptId];
    if (!att || att.userId !== user.id) return;
    att.incidents.push({ type, details, occurredAt: new Date().toISOString() });
  },

  async saveScratchpad(attemptId, { content }) {
    await delay(150, 300);
    const user = requireUser();
    const att = mockAttempts[attemptId];
    if (!att || att.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Attempt not found');
    }
    if (att.status !== AttemptStatus.InProgress) {
      throw makeError(409, 'AttemptClosed', 'Attempt is already closed.');
    }
    att.scratchpad = content || '';
  },

  async submitAttempt(attemptId) {
    await delay();
    const user = requireUser();
    const att = mockAttempts[attemptId];
    if (!att || att.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Attempt not found');
    }
    if (att.status === AttemptStatus.InProgress) {
      att.status = AttemptStatus.Submitted;
      att.submittedAt = new Date().toISOString();
    }
    return {
      status: att.status,
      submittedAt: att.submittedAt,
    };
  },

  async getMyResults() {
    await delay();
    const user = requireUser();
    const results = Object.values(mockResultsByAttempt)
      .filter((r) => r.userId === user.id)
      .map((r) => ({
        attemptId: r.attemptId,
        examTitle: r.examTitle,
        submittedAt: r.submittedAt,
        score: r.score,
        totalMarks: r.totalMarks,
        percentage: r.percentage,
        passed: r.passed,
      }));
    return results;
  },

  async getResultDetail(attemptId) {
    await delay();
    const user = requireUser();
    const res = mockResultsByAttempt[attemptId];
    if (!res || res.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Result not found or not yet published');
    }
    const disputes = mockDisputes
      .filter((d) => d.attemptId === attemptId && d.userId === user.id)
      .map((d) => ({
        id: d.id,
        attemptQuestionId: d.attemptQuestionId,
        category: d.category,
        status: d.status,
        resolution: d.resolution,
      }));

    return {
      examTitle: res.examTitle,
      examinerName: res.examinerName,
      submittedAt: res.submittedAt,
      score: res.score,
      totalMarks: res.totalMarks,
      percentage: res.percentage,
      passed: res.passed,
      passPercentage: res.passPercentage,
      breakdown: res.breakdown,
      disputeWindowEndsAt: res.disputeWindowEndsAt,
      disputes,
      hasReport: res.hasReport,
    };
  },

  async createDispute(attemptId, { attemptQuestionId, category, reason }) {
    await delay();
    const user = requireUser();
    const res = mockResultsByAttempt[attemptId];
    if (!res || res.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Result not found');
    }
    if (Date.now() > Date.parse(res.disputeWindowEndsAt)) {
      throw makeError(400, 'DisputeWindowClosed', 'The dispute window for this exam has ended.');
    }
    const duplicate = mockDisputes.find(
      (d) =>
        d.attemptId === attemptId &&
        d.attemptQuestionId === attemptQuestionId &&
        d.status === DisputeStatus.Open
    );
    if (duplicate) {
      throw makeError(409, 'DuplicateOpenDispute', 'An open dispute already exists for this question.');
    }
    const q = res.breakdown.find((b) => b.attemptQuestionId === attemptQuestionId);
    const newDispute = {
      id: `disp-${Date.now()}`,
      attemptId,
      userId: user.id,
      attemptQuestionId,
      questionOrder: q ? q.order : 1,
      category,
      reason,
      status: DisputeStatus.Open,
      resolution: null,
      createdAt: new Date().toISOString(),
    };
    mockDisputes.push(newDispute);
    return newDispute;
  },

  async getMyDisputes() {
    await delay(200, 400);
    const user = requireUser();
    return mockDisputes.filter((d) => d.userId === user.id);
  },

  async getAttemptAudit(attemptId) {
    await delay(200, 400);
    const user = requireUser();
    const res = mockResultsByAttempt[attemptId];
    if (!res || res.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Result not found');
    }
    return mockAuditByAttempt[attemptId] || [];
  },

  async downloadReportPdf(attemptId) {
    await delay();
    const user = requireUser();
    const res = mockResultsByAttempt[attemptId];
    if (!res || res.userId !== user.id) {
      throw makeError(404, 'NotFound', 'Report not found');
    }
    const code = res.reportCode || 'K7M9-P4Q2-R8V3';
    const pdfContent = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 120 >> stream
BT /F1 14 Tf 72 720 Td (ExamShield Result Report - ${res.examTitle}) Tj 0 -24 Td (Score: ${res.score}/${res.totalMarks} (${res.percentage}%) - Code: ${code}) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000412 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
482
%%EOF`;
    const blob = new Blob([pdfContent], { type: 'application/pdf' });
    return {
      blob,
      filename: `result-${code}.pdf`,
    };
  },

  async verifyCode(code) {
    await delay();
    const clean = (code || '').trim().toUpperCase();
    if (clean === 'RATE-4290-TEST') {
      throw makeError(429, 'RateLimited', 'Too many verification attempts. Please wait a minute and try again.');
    }
    const record = mockVerifyReports[clean];
    if (!record) {
      return { valid: false, reason: 'NotFound' };
    }
    return record;
  },

  async getPreferences() {
    await delay(150, 300);
    const user = requireUser();
    return { ...(mockPreferencesByUser[user.id] || PreferencesDefaults) };
  },

  async updatePreferences(prefs) {
    await delay(200, 350);
    const user = requireUser();
    mockPreferencesByUser[user.id] = {
      theme: prefs.theme || 'light',
      fontSize: prefs.fontSize || 'md',
      layout: prefs.layout || 'paletteRight',
      highContrast: !!prefs.highContrast,
      gradingLayout: prefs.gradingLayout || 'SplitScreen',
      autoAdvance: prefs.autoAdvance !== undefined ? !!prefs.autoAdvance : true,
      blindGrading: !!prefs.blindGrading,
    };
    return { ...mockPreferencesByUser[user.id] };
  },

  ...examinerMockHandlers,

  async getHealth() {
    await delay(100, 220);
    return {
      status: 'Healthy',
      database: 'Up',
      serverNow: new Date().toISOString(),
    };
  },

  async changePassword({ currentPassword, newPassword }) {
    await delay();
    const user = requireUser();
    if (currentPassword !== 'Demo@123') {
      throw makeError(400, 'InvalidCredentials', 'Current password is incorrect.');
    }
    const strength = evaluatePasswordStrength(newPassword || '');
    if (!strength.isValid) {
      throw makeError(400, 'WeakPassword', 'New password does not meet complexity requirements.');
    }
    user.mustChangePassword = false;
  },

  async getAdminDashboard() {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) {
      throw makeError(403, 'Forbidden', 'Admin access required.');
    }
    const nowMs = Date.now();
    const serverNow = new Date(nowMs).toISOString();

    const usersByRole = { Admin: 0, Examiner: 0, Candidate: 0 };
    let activeUsers = 0;
    for (const u of mockUsers) {
      usersByRole[u.role] = (usersByRole[u.role] || 0) + 1;
      if (u.isActive !== false) activeUsers += 1;
    }

    const allExams = getCombinedAdminExams(nowMs);
    const examsByStatus = { Draft: 0, Upcoming: 0, Ongoing: 0, Completed: 0 };
    for (const e of allExams) {
      examsByStatus[e.status] = (examsByStatus[e.status] || 0) + 1;
    }

    const allAttempts = Object.values(mockAttempts);
    const inProgress = allAttempts.filter((a) => a.status === AttemptStatus.InProgress).length;
    const submitted = allAttempts.filter((a) => a.status === AttemptStatus.Submitted).length;
    const autoSubmitted = allAttempts.filter((a) => a.status === AttemptStatus.AutoSubmitted).length;

    const openDisputesList = mockDisputes
      .filter((d) => d.status === DisputeStatus.Open)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

    let oldest = null;
    if (openDisputesList.length > 0) {
      const first = openDisputesList[0];
      const att = mockAttempts[first.attemptId];
      oldest = {
        examTitle: att?.examTitle || 'Object-Oriented Programming Final',
        createdAt: first.createdAt,
      };
    }

    const recentUsers = [...mockUsers]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 5)
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        isActive: u.isActive !== false,
        createdAt: u.createdAt,
      }));

    const recentExams = allExams.slice(0, 4).map((e) => ({
      examId: e.examId,
      title: e.title,
      examinerName: e.examinerName,
      status: e.status,
      startAt: e.startAt,
      endAt: e.endAt,
      durationMinutes: e.durationMinutes,
    }));

    return {
      serverNow,
      totalUsers: mockUsers.length,
      activeUsers,
      usersByRole,
      examsByStatus,
      activeExamWindows: examsByStatus.Ongoing,
      attemptsToday: {
        total: allAttempts.length,
        inProgress,
        submitted,
        autoSubmitted,
      },
      openDisputes: {
        count: openDisputesList.length,
        oldest,
      },
      recentUsers,
      recentExams,
    };
  },

  async getAdminUsers({ search = '', role = '', activeOnly = false, page = 1, pageSize = 10, sort = 'createdAt_desc' } = {}) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) {
      throw makeError(403, 'Forbidden', 'Admin access required.');
    }

    const filtered = filterUsersList({ search, role, activeOnly });
    if (sort === 'name_asc') {
      filtered.sort((a, b) => a.fullName.localeCompare(b.fullName));
    } else {
      filtered.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }

    const total = filtered.length;
    const startIdx = (Math.max(1, page) - 1) * pageSize;
    const items = filtered.slice(startIdx, startIdx + pageSize).map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      isActive: u.isActive !== false,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt || null,
    }));

    return { items, total, page, pageSize };
  },

  async getAdminUserDetail(userId) {
    await delay(200, 400);
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const u = mockUsers.find((item) => item.id === userId);
    if (!u) throw makeError(404, 'NotFound', 'User not found');

    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      isActive: u.isActive !== false,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt || null,
      impact: computeUserImpact(u),
    };
  },

  async createAdminUser({ fullName, email, role, temporaryPassword, mustChangePassword = true }) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const trimmedName = (fullName || '').trim();
    const trimmedEmail = (email || '').trim().toLowerCase();
    const errors = {};
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      errors.fullName = ['Full name must be between 2 and 100 characters.'];
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) || trimmedEmail.length > 254) {
      errors.email = ['Enter a valid email address.'];
    }
    const strength = evaluatePasswordStrength(temporaryPassword || '');
    if (!strength.isValid) {
      errors.temporaryPassword = ['Password must be 8+ chars with upper, lower, digit, and symbol.'];
    }
    if (Object.keys(errors).length > 0) {
      throw makeError(400, 'ValidationError', 'Please fix the highlighted fields.', errors);
    }

    if (mockUsers.some((u) => u.email.toLowerCase() === trimmedEmail)) {
      throw makeError(409, 'EmailTaken', 'An account with this email already exists.', {
        email: ['This email address is already registered.'],
      });
    }

    const newUser = {
      id: `u-${Date.now()}`,
      fullName: trimmedName,
      email: trimmedEmail,
      role: role || Role.Candidate,
      isActive: true,
      mustChangePassword: !!mustChangePassword,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
    };
    mockUsers.unshift(newUser);
    mockAdminAuditLogs.unshift({
      id: `aud-${Date.now()}`,
      at: new Date().toISOString(),
      actorId: admin.id,
      actorName: admin.fullName,
      action: AdminAuditAction.UserCreated,
      targetName: newUser.fullName,
      details: `Created ${newUser.role} account ${newUser.email}`,
    });

    return { ...newUser };
  },

  async updateAdminUser(userId, { fullName, role, isActive }) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const u = mockUsers.find((item) => item.id === userId);
    if (!u) throw makeError(404, 'NotFound', 'User not found');

    const trimmedName = (fullName || '').trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      throw makeError(400, 'ValidationError', 'Full name must be 2-100 characters.', {
        fullName: ['Full name must be between 2 and 100 characters.'],
      });
    }

    if (u.id === admin.id && (role !== u.role || isActive === false)) {
      throw makeError(409, 'CannotModifySelf', 'You cannot change your own role or deactivate your own account.');
    }

    const activeAdmins = mockUsers.filter((x) => x.role === Role.Admin && x.isActive !== false);
    if (u.role === Role.Admin && (role !== Role.Admin || isActive === false) && activeAdmins.length <= 1) {
      throw makeError(409, 'LastAdmin', 'At least one active admin is required.');
    }

    const impact = computeUserImpact(u);
    if (role !== u.role && (impact.inProgressAttempts > 0 || impact.ownedOpenExams > 0)) {
      throw makeError(
        409,
        'RoleChangeBlocked',
        'Cannot change role while this user has in-progress attempts or owns open exams.'
      );
    }

    const oldRole = u.role;
    const oldActive = u.isActive !== false;
    u.fullName = trimmedName;
    u.role = role;
    u.isActive = isActive;

    if (oldRole !== role) {
      mockAdminAuditLogs.unshift({
        id: `aud-${Date.now()}`,
        at: new Date().toISOString(),
        actorId: admin.id,
        actorName: admin.fullName,
        action: AdminAuditAction.RoleChanged,
        targetName: u.fullName,
        details: `Role changed from ${oldRole} to ${role}`,
      });
    } else if (oldActive !== isActive) {
      mockAdminAuditLogs.unshift({
        id: `aud-${Date.now()}`,
        at: new Date().toISOString(),
        actorId: admin.id,
        actorName: admin.fullName,
        action: isActive ? AdminAuditAction.UserActivated : AdminAuditAction.UserDeactivated,
        targetName: u.fullName,
        details: isActive ? 'Account activated' : 'Account deactivated',
      });
    } else {
      mockAdminAuditLogs.unshift({
        id: `aud-${Date.now()}`,
        at: new Date().toISOString(),
        actorId: admin.id,
        actorName: admin.fullName,
        action: AdminAuditAction.UserUpdated,
        targetName: u.fullName,
        details: 'Updated user profile',
      });
    }

    return { ...u };
  },

  async resetAdminUserPassword(userId, { temporaryPassword, mustChangePassword = true }) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const u = mockUsers.find((item) => item.id === userId);
    if (!u) throw makeError(404, 'NotFound', 'User not found');

    const strength = evaluatePasswordStrength(temporaryPassword || '');
    if (!strength.isValid) {
      throw makeError(400, 'WeakPassword', 'Temporary password does not meet complexity requirements.');
    }

    u.mustChangePassword = !!mustChangePassword;
    mockAdminAuditLogs.unshift({
      id: `aud-${Date.now()}`,
      at: new Date().toISOString(),
      actorId: admin.id,
      actorName: admin.fullName,
      action: AdminAuditAction.PasswordReset,
      targetName: u.fullName,
      details: `Temporary password issued (mustChangePassword=${!!mustChangePassword})`,
    });
  },

  async deactivateAdminUser(userId) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const u = mockUsers.find((item) => item.id === userId);
    if (!u) throw makeError(404, 'NotFound', 'User not found');
    if (u.id === admin.id) {
      throw makeError(409, 'CannotModifySelf', "You can't deactivate your own account.");
    }
    const activeAdmins = mockUsers.filter((x) => x.role === Role.Admin && x.isActive !== false);
    if (u.role === Role.Admin && activeAdmins.length <= 1) {
      throw makeError(409, 'LastAdmin', 'At least one active admin is required.');
    }

    u.isActive = false;
    mockAdminAuditLogs.unshift({
      id: `aud-${Date.now()}`,
      at: new Date().toISOString(),
      actorId: admin.id,
      actorName: admin.fullName,
      action: AdminAuditAction.UserDeactivated,
      targetName: u.fullName,
      details: 'Account deactivated by administrator',
    });
    return { ...u };
  },

  async activateAdminUser(userId) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const u = mockUsers.find((item) => item.id === userId);
    if (!u) throw makeError(404, 'NotFound', 'User not found');

    u.isActive = true;
    mockAdminAuditLogs.unshift({
      id: `aud-${Date.now()}`,
      at: new Date().toISOString(),
      actorId: admin.id,
      actorName: admin.fullName,
      action: AdminAuditAction.UserActivated,
      targetName: u.fullName,
      details: 'Account activated by administrator',
    });
    return { ...u };
  },

  async exportAdminUsers({ search = '', role = '', activeOnly = false } = {}) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const filtered = filterUsersList({ search, role, activeOnly });
    const header = 'Id,FullName,Email,Role,IsActive,CreatedAt';
    const lines = filtered.map((u) =>
      [u.id, `"${u.fullName}"`, u.email, u.role, u.isActive !== false, u.createdAt].join(',')
    );
    const csv = [header, ...lines].join('\n');

    mockAdminAuditLogs.unshift({
      id: `aud-${Date.now()}`,
      at: new Date().toISOString(),
      actorId: admin.id,
      actorName: admin.fullName,
      action: AdminAuditAction.UsersExported,
      targetName: 'Users CSV',
      details: `Exported ${filtered.length} user records`,
    });

    return {
      blob: new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      filename: 'examshield-users.csv',
    };
  },

  async importAdminUsers(file, dryRun = true) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const text = await file.text();
    if (!text.trim()) throw makeError(400, 'EmptyFile', 'Uploaded file is empty.');

    const isJson = file.name.toLowerCase().endsWith('.json');
    let rawRows = [];
    if (isJson) {
      try {
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed)) throw new Error('Expected array');
        rawRows = parsed.map((r, i) => ({ row: i + 1, ...r }));
      } catch {
        throw makeError(400, 'InvalidJson', 'File must contain a valid JSON array of users.');
      }
    } else {
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        throw makeError(400, 'InvalidCsv', 'CSV must include a header row and at least one user row.');
      }
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      if (!headers.includes('email') || !headers.includes('fullname')) {
        throw makeError(400, 'InvalidColumns', 'Missing required columns: fullName, email.');
      }
      for (let i = 1; i < lines.length; i += 1) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        const obj = { row: i + 1 };
        headers.forEach((h, idx) => {
          if (h === 'fullname') obj.fullName = cols[idx] || '';
          else obj[h] = cols[idx] || '';
        });
        rawRows.push(obj);
      }
    }

    const errors = [];
    const valid = [];
    const seenEmails = new Set(mockUsers.map((u) => u.email.toLowerCase()));

    for (const r of rawRows) {
      const name = String(r.fullName || '').trim();
      const email = String(r.email || '').trim().toLowerCase();
      const role = r.role || Role.Candidate;

      if (name.length < 2 || name.length > 100) {
        errors.push({ row: r.row, field: 'fullName', value: name, message: 'Full name must be 2–100 chars.' });
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ row: r.row, field: 'email', value: email, message: 'Invalid email format.' });
      } else if (![Role.Candidate, Role.Examiner, Role.Admin].includes(role)) {
        errors.push({ row: r.row, field: 'role', value: role, message: 'Role must be Candidate, Examiner, or Admin.' });
      } else if (seenEmails.has(email)) {
        errors.push({ row: r.row, field: 'email', value: email, message: 'Email already exists or is duplicated.' });
      } else {
        seenEmails.add(email);
        valid.push({ row: r.row, fullName: name, email, role });
      }
    }

    if (!dryRun && valid.length > 0) {
      for (const v of valid) {
        mockUsers.unshift({
          id: `u-${Date.now()}-${v.row}`,
          fullName: v.fullName,
          email: v.email,
          role: v.role,
          isActive: true,
          mustChangePassword: true,
          createdAt: new Date().toISOString(),
          lastLoginAt: null,
        });
      }
      mockAdminAuditLogs.unshift({
        id: `aud-${Date.now()}`,
        at: new Date().toISOString(),
        actorId: admin.id,
        actorName: admin.fullName,
        action: AdminAuditAction.UserCreated,
        targetName: `${valid.length} imported users`,
        details: `Bulk imported ${valid.length} user record(s) from ${file.name}`,
      });
    }

    return {
      fileName: file.name,
      sizeBytes: file.size,
      totalRows: rawRows.length,
      validRows: valid.length,
      errors,
      preview: valid.slice(0, 5),
      imported: dryRun ? 0 : valid.length,
    };
  },

  async getAdminExams({ status = '', search = '', examinerId = '', page = 1, pageSize = 10 } = {}) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const all = getCombinedAdminExams(Date.now());
    const counts = {
      All: all.length,
      Draft: all.filter((e) => e.status === ExamStatus.Draft).length,
      Upcoming: all.filter((e) => e.status === ExamStatus.Upcoming).length,
      Ongoing: all.filter((e) => e.status === ExamStatus.Ongoing).length,
      Completed: all.filter((e) => e.status === ExamStatus.Completed).length,
    };

    const q = search.trim().toLowerCase();
    const filtered = all.filter((e) => {
      if (status && e.status !== status) return false;
      if (examinerId && e.examinerId !== examinerId) return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.examinerName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const startIdx = (Math.max(1, page) - 1) * pageSize;
    const items = filtered.slice(startIdx, startIdx + pageSize);

    return { items, total: filtered.length, counts, page, pageSize };
  },

  async getAdminExamsSummary() {
    await delay(150, 300);
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const all = getCombinedAdminExams(Date.now());
    const allAttempts = Object.values(mockAttempts);
    const incidentSignalsToday = allAttempts.reduce(
      (acc, a) => acc + (a.incidents ? a.incidents.length : 0),
      0
    );

    return {
      ongoingExams: all.filter((e) => e.status === ExamStatus.Ongoing).length,
      attemptsInProgress: allAttempts.filter((a) => a.status === AttemptStatus.InProgress).length,
      submissionsToday: allAttempts.filter(
        (a) => a.status === AttemptStatus.Submitted || a.status === AttemptStatus.AutoSubmitted
      ).length,
      incidentSignalsToday,
      serverNow: new Date().toISOString(),
    };
  },

  async getAdminExamDetail(examId) {
    await delay(180, 350);
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const all = getCombinedAdminExams(Date.now());
    const item = all.find((e) => e.examId === examId);
    if (!item) throw makeError(404, 'NotFound', 'Exam not found');
    return item;
  },

  async getAdminQuestions({ search = '', category = '', difficulty = '', type = '', page = 1, pageSize = 10 } = {}) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const q = search.trim().toLowerCase();
    const filtered = mockAdminQuestions.filter((item) => {
      if (category && item.category !== category) return false;
      if (difficulty && item.difficulty !== difficulty) return false;
      if (type && item.type !== type) return false;
      if (q && !item.text.toLowerCase().includes(q) && !item.id.toLowerCase().includes(q)) return false;
      return true;
    });

    const startIdx = (Math.max(1, page) - 1) * pageSize;
    const items = filtered.slice(startIdx, startIdx + pageSize).map((item) => ({
      id: item.id,
      type: item.type,
      text: item.text,
      category: item.category,
      difficulty: item.difficulty,
      marks: item.marks,
      createdByName: item.createdByName,
      usedInExams: item.usedInExams,
    }));

    return { items, total: filtered.length, page, pageSize };
  },

  async getAdminQuestionFilters() {
    await delay(100, 200);
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');
    return { categories: mockQuestionCategories };
  },

  async getAdminQuestionDetail(id) {
    await delay(150, 300);
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const q = mockAdminQuestions.find((item) => item.id === id);
    if (!q) throw makeError(404, 'NotFound', 'Question not found');
    return { ...q };
  },

  async getAdminAuditLogs({ action = '', actorId = '', from = '', to = '', page = 1, pageSize = 10 } = {}) {
    await delay();
    const admin = requireUser();
    if (admin.role !== Role.Admin) throw makeError(403, 'Forbidden', 'Admin access required.');

    const fromMs = from ? Date.parse(from) : null;
    const toMs = to ? Date.parse(to) + 24 * 3600 * 1000 - 1 : null;

    const filtered = mockAdminAuditLogs.filter((entry) => {
      if (action && entry.action !== action) return false;
      if (actorId && entry.actorId !== actorId) return false;
      const atMs = Date.parse(entry.at);
      if (fromMs && atMs < fromMs) return false;
      if (toMs && atMs > toMs) return false;
      return true;
    });

    const startIdx = (Math.max(1, page) - 1) * pageSize;
    const items = filtered.slice(startIdx, startIdx + pageSize);
    return { items, total: filtered.length, page, pageSize };
  },
};

function filterUsersList({ search = '', role = '', activeOnly = false }) {
  const q = search.trim().toLowerCase();
  return mockUsers.filter((u) => {
    if (activeOnly && u.isActive === false) return false;
    if (role && u.role !== role) return false;
    if (q && !u.fullName.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
}

function computeUserImpact(u) {
  const attempts = Object.values(mockAttempts).filter((a) => a.userId === u.id);
  const inProgressAttempts = attempts.filter((a) => a.status === AttemptStatus.InProgress).length;
  const nowMs = Date.now();
  const upcomingEnrollments = mockExams.filter(
    (e) => e.enrolledUserIds.includes(u.id) && Date.parse(e.startAt) > nowMs
  ).length;
  const ownedOpenExams = mockExams.filter(
    (e) => e.examinerName === u.fullName && Date.parse(e.endAt) > nowMs
  ).length;
  return { inProgressAttempts, upcomingEnrollments, ownedOpenExams };
}

function getCombinedAdminExams(nowMs) {
  const examinerByName = new Map(
    mockUsers.filter((u) => u.role === Role.Examiner).map((u) => [u.fullName, u.id])
  );

  const published = mockExams.map((e) => {
    const startMs = Date.parse(e.startAt);
    const endMs = Date.parse(e.endAt);
    let status = ExamStatus.Ongoing;
    if (nowMs < startMs) status = ExamStatus.Upcoming;
    else if (nowMs >= endMs) status = ExamStatus.Completed;

    const attempts = Object.values(mockAttempts).filter((a) => a.examId === e.examId);
    const inProgressCount = attempts.filter((a) => a.status === AttemptStatus.InProgress).length;
    const submittedCount = attempts.filter(
      (a) => a.status === AttemptStatus.Submitted || a.status === AttemptStatus.AutoSubmitted
    ).length;
    const gradedCount = e.resultsPublished ? submittedCount : 0;

    return {
      examId: e.examId,
      title: e.title,
      examinerId: examinerByName.get(e.examinerName) || 'u-examiner',
      examinerName: e.examinerName,
      status,
      startAt: e.startAt,
      endAt: e.endAt,
      durationMinutes: e.durationMinutes,
      totalMarks: e.totalMarks,
      passPercentage: e.passPercentage,
      questionCount: e.questionCount,
      shuffleQuestions: e.examId === 'exam-1',
      shuffleOptions: e.examId === 'exam-1',
      instructions: e.instructions,
      enrolledCount: e.enrolledUserIds.length,
      inProgressCount,
      submittedCount,
      gradedCount,
      resultsPublished: e.resultsPublished,
    };
  });

  const drafts = mockAdminDraftExams.map((d) => ({
    ...d,
    enrolledCount: d.enrolledUserIds.length,
    inProgressCount: 0,
    submittedCount: 0,
    gradedCount: 0,
  }));

  return [...published, ...drafts];
}

