# API quản lý tài khoản

Các API dưới đây yêu cầu `Authorization: Bearer <accessToken>`, tài khoản đang hoạt động, vai trò `admin` và quyền RBAC `users:manage`. Không thay đổi seed RBAC. Các thao tác trả dữ liệu công khai theo mẫu `{ "success": true, "data": ... }`; lỗi theo mẫu `{ "success": false, "message": "..." }`.

## Danh sách và chi tiết

- `GET /api/users?page=1&limit=20&email=...&role=...&faculty=...&status=...&isVerified=true`: `data` gồm `items`, `total`, `page`, `limit`, `totalPages`. `limit` từ 1 đến 100; `page` từ 1 đến 100000. Lọc email không phân biệt hoa thường, tìm theo chuỗi con. `role`: `admin`, `advisor`, `instructor`, `student`; `status`: `active`, `inactive`, `locked`; `faculty` là ObjectId; `isVerified` là `true` hoặc `false`.
- `GET /api/users/instructors`: cùng tham số và cấu trúc phân trang, kết quả luôn chỉ gồm `instructor`.
- `GET /api/users/:userId`: chi tiết tài khoản. Không tồn tại trả 404; ObjectId không hợp lệ trả 400.

Các trường trả về chỉ gồm `_id`, `email`, `role`, `faculty` (gồm `_id`, `facultyCode`, `name`, `status` nếu có), `status`, `isVerified`, `lastLogin`, `createdAt`, `updatedAt`. Không trả password, phiên bản token hay token.

## Tạo tài khoản nhân sự

`POST /api/users/staff`

```json
{ "email": "giangvien@example.edu", "password": "mat-khau-rieng", "role": "instructor", "facultyId": "<facultyObjectId>" }
```

Chỉ nhận vai trò `instructor` hoặc `advisor`; khoa phải đang hoạt động. Email được chuẩn hóa và phải là duy nhất. Mật khẩu ít nhất 8 ký tự và không quá 72 byte UTF-8; được băm qua middleware User Model. Trả 201 với `data` là tài khoản công khai; mặc định `active` và `isVerified: false`. Không có kênh gửi mật khẩu trong API này: cần bàn giao thông tin theo quy trình an toàn riêng.

## Trạng thái và phân công

- `PATCH /api/users/:userId/status`, body `{ "status": "active" | "inactive" | "locked" }`: không cho tự khóa/vô hiệu hóa. Thay đổi trạng thái tăng `authVersion`, khiến access token cũ không còn hiệu lực, kể cả sau khi mở khóa. Trên MongoDB standalone, việc chuyển admin đang hoạt động sang `inactive`/`locked` trả 503 để không vi phạm bảo vệ admin cuối cùng dưới tải đồng thời; trên replica set hoặc sharded cluster sử dụng transaction. Không có API xóa cứng.
- `PATCH /api/users/instructors/:userId/faculty`, body `{ "facultyId": "<facultyObjectId>" }`: tài khoản phải là instructor đang hoạt động, khoa đích phải hoạt động. Không chuyển nếu bất kỳ lớp học phần được phân công thuộc khoa khác hoặc không xác định được khoa.
- `PATCH /api/advisors/:advisorId/faculty` vẫn là API phân công khoa Advisor; yêu cầu `users:manage` và ghi AuditLog.

## Giới hạn bảo mật hiện tại

Chưa có API yêu cầu đặt lại mật khẩu: hệ thống chưa có quy trình khôi phục/mã một lần/kênh gửi an toàn. Không dùng các script mật khẩu mặc định có sẵn làm API. Khi đổi mật khẩu qua `User.save()`, User Model tăng `authVersion`; các lệnh cập nhật password trực tiếp qua MongoDB hoặc `updateOne` bỏ qua middleware Model và **không tự thu hồi token**, cần được thay thế trước khi dùng trong vận hành. Không lưu hay log mật khẩu hoặc token trong AuditLog.

Audit các thay đổi không dùng transaction được ghi nhận trước khi thao tác, sau đó đánh dấu thành công. Nếu cơ sở dữ liệu lỗi đúng giữa thay đổi và cập nhật log, thao tác có thể đã xảy ra nhưng log vẫn là `failure`; cần transaction để đảm bảo tính nguyên tử. Phân công khoa cũng kiểm tra lớp trước khi cập nhật; thay đổi phân công đồng thời từ đường khác chưa được đồng bộ bằng transaction.

## Kiểm thử

`node test/user-management.integration.js` dùng cơ sở dữ liệu kiểm thử riêng trên máy chủ MongoDB được cấu hình, thực hiện thao tác HTTP và dọn các bản ghi đã tạo. Không chạy seed trên cơ sở dữ liệu ứng dụng.
