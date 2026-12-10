const { test, mock, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const Faculty = require("../src/modules/curriculums/faculty.model");
const Major = require("../src/modules/curriculums/major.model");
const StudentProfile = require("../src/modules/students/student-profile.model");
const User = require("../src/modules/users/user.model");
const service = require("../src/modules/curriculums/curriculum.service");

const id = "507f1f77bcf86cd799439011";
afterEach(() => mock.restoreAll());

test("tạo khoa chuẩn hóa dữ liệu và bỏ qua trường không thuộc biểu mẫu", async () => {
    const create = mock.method(Faculty, "create", async (value) => value);
    const result = await service.createFaculty({ facultyCode: " CNTT ", name: " Công nghệ thông tin ", status: "inactive" });
    assert.deepEqual(result, { facultyCode: "CNTT", name: "Công nghệ thông tin" });
    assert.equal(create.mock.callCount(), 1);
    await assert.rejects(service.createFaculty({ facultyCode: " ", name: "Khoa" }), { statusCode: 400 });
});

test("sửa tên khoa kiểm tra dữ liệu và không thay đổi mã", async () => {
    const update = mock.method(Faculty, "findByIdAndUpdate", async (_id, value) => value);
    assert.deepEqual(await service.updateFacultyName(id, " Khoa mới "), { name: "Khoa mới" });
    assert.deepEqual(update.mock.calls[0].arguments[1], { name: "Khoa mới" });
    await assert.rejects(service.updateFacultyName(id, "   "), { statusCode: 400 });
});

test("từ chối xóa khoa đang có ngành hoặc sinh viên", async () => {
    const remove = mock.fn();
    mock.method(Faculty, "findById", async () => ({ _id: id, facultyCode: "CNTT", deleteOne: remove }));
    const major = mock.method(Major, "exists", async () => ({ _id: id }));
    const student = mock.method(StudentProfile, "exists", async () => null);
    const user = mock.method(User, "exists", async () => null);
    await assert.rejects(service.deleteFaculty(id), { statusCode: 409 });
    major.mock.mockImplementation(async () => null);
    student.mock.mockImplementation(async () => ({ _id: id }));
    await assert.rejects(service.deleteFaculty(id), { statusCode: 409 });
    student.mock.mockImplementation(async () => null);
    user.mock.mockImplementation(async () => ({ _id: id }));
    await assert.rejects(service.deleteFaculty(id), { statusCode: 409 });
    assert.equal(remove.mock.callCount(), 0);
});

test("cho phép xóa khoa chưa có liên kết", async () => {
    const remove = mock.fn(async () => {});
    mock.method(Faculty, "findById", async () => ({ _id: id, facultyCode: "CNTT", deleteOne: remove }));
    mock.method(Major, "exists", async () => null);
    mock.method(StudentProfile, "exists", async () => null);
    mock.method(User, "exists", async () => null);
    await service.deleteFaculty(id);
    assert.equal(remove.mock.callCount(), 1);
});
