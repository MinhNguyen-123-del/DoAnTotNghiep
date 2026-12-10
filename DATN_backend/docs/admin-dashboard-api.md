# API Admin: dashboard, xác minh nhân sự và nhật ký

Mọi endpoint cần Bearer token, tài khoản active, vai trò admin và các quyền nêu dưới đây. Response thành công `{ "success": true, "data": ... }`.

## Xác minh nhân sự

`PATCH /api/users/:userId/staff-verification`, quyền `users:manage`, body `{ "confirm": true }`. Admin phải kiểm tra hồ sơ nhân sự ngoài hệ thống trước khi xác nhận. Chỉ Instructor/Advisor active, có khoa active; ghi `user:staff_verify` vào AuditLog. Response là thông tin tài khoản công khai, có `staffVerified` và `isVerified`. Thao tác này không xác thực quyền sở hữu email và không thay đổi `isVerified`. Nghiệp vụ hiện có tiếp tục chấp nhận `isVerified` của tài khoản cũ để tương thích; các giá trị cũ không chứng minh email đã được xác thực. Không có chức năng thu hồi xác minh trong giai đoạn này.

## Dashboard

`GET /api/admin/dashboard?semester=<ObjectId>`: quyền `analytics:read` và `audit:read` vì response bao gồm hoạt động gần đây. Bỏ `semester` để xem toàn bộ học kỳ. Mã không hợp lệ trả 400; học kỳ không tồn tại trả 404.

`data` gồm `semester`, `users` (total, byRole, byStatus, unverified), `education` (faculties, majors, administrativeClasses, subjects, curriculums, semesters, students), `courseClasses` (total, byStatus, noInstructor, noEnrollment, noGrading), `academicRecords` (byStatus, pendingCompleteComponents), `alerts` (total, byType, bySeverity, studentsAtRisk), `charts` và `recentActivities`.

Lọc học kỳ chỉ áp dụng lớp học phần, bản ghi điểm và cảnh báo; `users`, `education`, sinh viên theo khoa/ngành và hoạt động gần đây là toàn hệ thống. Phân loại khoa/ngành dùng mã snapshot trên StudentProfile, nhóm null là chưa có mã. Lớp chưa ghi danh nghĩa là không có CourseEnrollment `enrolled`; chưa cấu hình trọng số là mảng gradingComponents rỗng hoặc thiếu. `pendingCompleteComponents` chỉ đếm pending có ít nhất một điểm thành phần và các điểm đều được nhập trong khoảng 0–10; không khẳng định đủ mọi điều kiện xác nhận (điểm danh, ghi danh, cấu hình và trạng thái lớp). API không tính GPA. Cảnh báo chỉ tính active, số sinh viên rủi ro được khử trùng.

## AuditLog

Các API sau cần `audit:read`:

- `GET /api/admin/audit-logs?page=1&limit=20&actor=<id>&action=<action>&resource=<resource>&resourceId=<id>&from=<ISO-date>&to=<ISO-date>`: response `{ items, total, page, limit, totalPages }`, các bộ lọc chính xác; khoảng thời gian bao gồm hai đầu.
- `GET /api/admin/audit-logs/recent`: tối đa 10 nhật ký mới nhất.
- `GET /api/admin/audit-logs/:id`: chi tiết hoặc 404.

Chỉ trả `_id`, `actor`, `actorRole`, `action`, `resource`, `resourceId`, `targetStudent`, `outcome`, `createdAt`, `updatedAt`; không trả metadata vì log cũ có thể chứa thông tin nhạy cảm. Không có API sửa/xóa log. Dashboard trả tối đa 5 hoạt động mới nhất cùng định dạng.

## RBAC

- `GET /api/admin/roles` yêu cầu `roles:manage`, trả danh sách role và permissions đã populate.
- `GET /api/admin/permissions` yêu cầu `permissions:manage`, trả danh sách permission.

Không thay đổi seed hoặc cung cấp API ghi RBAC.

## Kiểm thử và giới hạn

`node test/admin-dashboard.integration.js` tạo cơ sở dữ liệu kiểm thử riêng và dọn bản ghi khi kết thúc. Dashboard chạy nhiều truy vấn song song, không dùng snapshot transaction: kết quả có thể lệch tạm thời nếu dữ liệu thay đổi trong khi truy vấn. Audit xác minh dùng cơ chế audit hiện có; trên standalone, cập nhật tài khoản và kết quả log không nguyên tử. Bảo vệ thay đổi trạng thái admin trên standalone không thay đổi. Chưa triển khai khôi phục mật khẩu hoặc sửa điểm đã xác nhận.
