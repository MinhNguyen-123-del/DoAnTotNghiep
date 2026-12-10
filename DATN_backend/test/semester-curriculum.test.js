const { test, mock, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const CurriculumVersion = require("../src/modules/curriculums/curriculum-version.model");
const CurriculumSemesterPlan = require("../src/modules/curriculums/curriculum-semester-plan.model");
const CurriculumSubject = require("../src/modules/curriculums/curriculum-subject.model");
const Subject = require("../src/modules/academic/models/subject.model");
const Semester = require("../src/modules/academic/models/semester.model");
const { authorize } = require("../src/middlewares/role.middleware");
const plans = require("../src/modules/curriculums/curriculum-semester-plan.service");
const curriculum = require("../src/modules/curriculums/curriculum.service");
const id = "507f1f77bcf86cd799439011";
const subjectId = "507f1f77bcf86cd799439012";
afterEach(() => mock.restoreAll());

test("quyền admin được phép, sinh viên bị từ chối thao tác quản trị", () => {
    const middleware = authorize("admin");
    let status; let nextCalled = false;
    const response = { status(value) { status = value; return this; }, json() { return this; } };
    middleware({ user: { role: "student" } }, response, () => { nextCalled = true; });
    assert.equal(status, 403);
    assert.equal(nextCalled, false);
    middleware({ user: { role: "admin" } }, response, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
});

test("học kỳ từ chối ngày kết thúc trước ngày bắt đầu", async () => {
    const semester = new Semester({ semesterCode: "HK1", semesterName: "Học kỳ 1", academicYear: "2026-2027", startDate: "2026-09-01", endDate: "2026-08-01" });
    await assert.rejects(semester.validate(), /Ngày kết thúc phải sau ngày bắt đầu/);
});

test("lưu kế hoạch bản nháp và đọc lại dữ liệu đã lưu", async () => {
    let saved;
    mock.method(CurriculumVersion, "findById", async () => ({ _id: id, status: "draft" }));
    mock.method(CurriculumSemesterPlan, "findOneAndUpdate", async (filter, update) => { saved = { ...filter, ...update.$set }; return saved; });
    mock.method(CurriculumSemesterPlan, "find", () => ({ sort: () => ({ lean: async () => [saved] }) }));
    await plans.saveSemesterPlan({ curriculumVersion: id, semesterNumber: 1, expectedCredits: 15, note: " Học kỳ đầu " });
    assert.deepEqual(await plans.getSemesterPlans(id), [{ curriculumVersion: id, semesterNumber: 1, expectedCredits: 15, note: "Học kỳ đầu" }]);
});

test("không lưu kế hoạch cho phiên bản không phải bản nháp", async () => {
    mock.method(CurriculumVersion, "findById", async () => ({ _id: id, status: "active" }));
    const update = mock.method(CurriculumSemesterPlan, "findOneAndUpdate", async () => ({}));
    await assert.rejects(plans.saveSemesterPlan({ curriculumVersion: id, semesterNumber: 1, expectedCredits: 10 }), { statusCode: 409 });
    assert.equal(update.mock.callCount(), 0);
});

test("thêm môn vào bản nháp dùng tín chỉ môn và không ghi đè yêu cầu tốt nghiệp", async () => {
    mock.method(CurriculumVersion, "findById", async () => ({ _id: id, curriculum: id, status: "draft", totalCreditsRequired: 130 }));
    mock.method(Subject, "findById", async () => ({ _id: subjectId, credits: 3, status: "active" }));
    mock.method(CurriculumSubject, "create", async (data) => data);
    const update = mock.method(CurriculumVersion, "findByIdAndUpdate", async () => null);
    const result = await curriculum.addSubjectToCurriculumVersion(id, { subject: subjectId, isRequired: false, credits: 99 });
    assert.equal(result.credits, 3);
    assert.equal(result.isRequired, false);
    assert.equal(update.mock.callCount(), 0);
});

test("không thêm môn vào phiên bản đã áp dụng", async () => {
    mock.method(CurriculumVersion, "findById", async () => ({ _id: id, status: "active" }));
    const create = mock.method(CurriculumSubject, "create", async () => ({}));
    await assert.rejects(curriculum.addSubjectToCurriculumVersion(id, { subject: subjectId }), { statusCode: 409 });
    assert.equal(create.mock.callCount(), 0);
});
