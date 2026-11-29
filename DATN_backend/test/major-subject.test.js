const { test, mock, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const Faculty = require("../src/modules/curriculums/faculty.model");
const Major = require("../src/modules/curriculums/major.model");
const Subject = require("../src/modules/academic/models/subject.model");
const Curriculum = require("../src/modules/curriculums/curriculum.model");
const CurriculumSubject = require("../src/modules/curriculums/curriculum-subject.model");
const Prerequisite = require("../src/modules/curriculums/prerequisite.model");
const Student = require("../src/modules/students/student-profile.model");
const AdministrativeClass = require("../src/modules/administrative-class/administrative-class.model");
const Record = require("../src/modules/academic/models/academic-record.model");
const CourseClass = require("../src/modules/attendance/models/course-class.model");
const PlannedCourse = require("../src/modules/study-plans/models/planned-course.model");
const service = require("../src/modules/curriculums/curriculum.service");
const id = "507f1f77bcf86cd799439011";
afterEach(() => mock.restoreAll());

test("thêm ngành kiểm tra khoa và chuẩn hóa dữ liệu", async () => {
    mock.method(Faculty, "findById", async () => ({ _id: id, status: "active" }));
    mock.method(Major, "create", async (data) => data);
    assert.deepEqual(await service.createMajor({ majorCode: " CNTT ", name: " Công nghệ ", faculty: id }), { majorCode: "CNTT", name: "Công nghệ", faculty: id });
});

test("không tạo ngành thuộc khoa ngừng hoạt động", async () => {
    mock.method(Faculty, "findById", async () => ({ _id: id, status: "inactive" }));
    await assert.rejects(service.createMajor({ majorCode: "CNTT", name: "Công nghệ", faculty: id }), { statusCode: 409 });
});

test("sửa chỉ thay đổi tên ngành và tên môn", async () => {
    mock.method(Major, "findByIdAndUpdate", async (_id, data) => data);
    mock.method(Subject, "findByIdAndUpdate", async (_id, data) => data);
    assert.deepEqual(await service.updateMajorName(id, " Ngành mới "), { name: "Ngành mới" });
    assert.deepEqual(await service.updateSubjectName(id, " Môn mới "), { subjectName: "Môn mới" });
    await assert.rejects(service.updateSubjectName(id, " "), { statusCode: 400 });
});

test("ngăn xóa ngành khi có lớp sử dụng, cho phép xóa khi không còn liên kết", async () => {
    const remove = mock.fn(async () => {});
    mock.method(Major, "findById", async () => ({ _id: id, majorCode: "CNTT", deleteOne: remove }));
    mock.method(Curriculum, "exists", async () => null);
    const linked = mock.method(AdministrativeClass, "exists", async () => ({ _id: id }));
    mock.method(Student, "exists", async () => null);
    await assert.rejects(service.deleteMajor(id), { statusCode: 409 });
    linked.mock.mockImplementation(async () => null);
    await service.deleteMajor(id);
    assert.equal(remove.mock.callCount(), 1);
});

test("ngăn xóa môn khi có kết quả hoặc môn tiên quyết", async () => {
    const remove = mock.fn(async () => {});
    mock.method(Subject, "findById", async () => ({ _id: id, deleteOne: remove }));
    const record = mock.method(Record, "exists", async () => ({ _id: id }));
    mock.method(CourseClass, "exists", async () => null);
    mock.method(PlannedCourse, "exists", async () => null);
    mock.method(CurriculumSubject, "exists", async () => null);
    const prerequisite = mock.method(Prerequisite, "exists", async () => null);
    await assert.rejects(service.deleteSubject(id), { statusCode: 409 });
    record.mock.mockImplementation(async () => null);
    prerequisite.mock.mockImplementation(async () => ({ _id: id }));
    await assert.rejects(service.deleteSubject(id), { statusCode: 409 });
    prerequisite.mock.mockImplementation(async () => null);
    await service.deleteSubject(id);
    assert.equal(remove.mock.callCount(), 1);
});

test("tạo môn học xác thực tín chỉ", async () => {
    mock.method(Subject, "create", async (data) => data);
    assert.deepEqual(await service.createSubject({ subjectCode: " MH1 ", subjectName: " Toán ", credits: 3 }), { subjectCode: "MH1", subjectName: "Toán", credits: 3 });
    await assert.rejects(service.createSubject({ subjectCode: "MH1", subjectName: "Toán", credits: -1 }), { statusCode: 400 });
});
