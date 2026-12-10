# Tạo tài khoản và hồ sơ sinh viên

`POST /api/students/with-account` yêu cầu Bearer token, vai trò Admin và quyền `users:manage`.

Body: `email`, `password`, `studentCode`, `fullName`, `facultyId`, `majorId`, `curriculumVersion`, `cohort`, `admissionYear` (số nguyên), và `administrativeClass` (ObjectId, không bắt buộc). Khoa, ngành, chương trình và phiên bản phải active; phiên bản phải thuộc ngành, khóa phải khớp; lớp phải active và khớp ngành, khoa, khóa và chương trình. Backend tự đặt vai trò student, không xác thực email. Response 201 chỉ trả thông tin công khai của tài khoản và hồ sơ, không trả password/hash.

API `POST /api/students` vẫn hỗ trợ hợp đồng tạo hồ sơ từ tài khoản đã đăng ký. Khi gửi thêm `facultyId` và `majorId`, API kiểm tra các liên kết như trên và có thể nhận `administrativeClass`.

## Giới hạn vận hành standalone

Tài khoản mới có trạng thái inactive và dấu khởi tạo nội bộ; chỉ được kích hoạt và xóa dấu khi hồ sơ đã lưu thành công. Đăng nhập và API đổi trạng thái từ chối tài khoản có dấu này; API tạo hồ sơ cũ cũng từ chối liên kết tài khoản đang khởi tạo. Nếu lưu hồ sơ thất bại và xác nhận chưa có hồ sơ, service chỉ xóa tài khoản mới có đúng dấu và vẫn inactive. Không xóa hồ sơ đã ghi hoặc tài khoản đã thay đổi trạng thái.

MongoDB standalone không cung cấp atomic transaction. Nếu kết nối hỏng ở thời điểm chưa biết thao tác ghi đã thành công hay chưa, hoặc lỗi sau khi hồ sơ được ghi, tài khoản có thể còn inactive với dấu khởi tạo; cần quản trị viên kiểm tra trực tiếp quan hệ User–StudentProfile và AuditLog trước khi xử lý. Nếu lỗi xảy ra khi cập nhật AuditLog sau kích hoạt, dữ liệu có thể đã được tạo dù API báo lỗi; tìm theo email/mã sinh viên trước khi thử lại. Không tự xóa tài khoản hoặc hồ sơ khi chưa kiểm tra dữ liệu nghiệp vụ liên quan.

Hệ thống chưa có cơ chế buộc đổi mật khẩu lần đầu hoặc kênh gửi mật khẩu. Cần bàn giao mật khẩu riêng qua kênh an toàn; không dùng mật khẩu chung.

Kiểm thử: `node test/student-provision.integration.js` chạy trên database MongoDB kiểm thử riêng và dọn các bản ghi thử nghiệm.
