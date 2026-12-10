import { getError } from "../../utils/error";

export function curriculumError(error: unknown) {
  const message = getError(error);
  const translations: Record<string, string> = {
    "Du lieu da ton tai hoac bi trung": "Dữ liệu đã tồn tại hoặc bị trùng.",
    "Chi duoc phep chinh sua phien ban o trang thai draft": "Chỉ được chỉnh sửa phiên bản bản nháp.",
    "Khong tim thay phien ban chuong trinh": "Không tìm thấy phiên bản chương trình.",
    "Khong tim thay chuong trinh dao tao": "Không tìm thấy chương trình đào tạo.",
    "Khong tim thay mon hoc": "Không tìm thấy môn học.",
    "Mon hoc khong the la dieu kien cua chinh no": "Môn học không thể là điều kiện của chính nó.",
    "Dieu kien tien quyet tao thanh chu trinh": "Điều kiện tiên quyết tạo thành chu trình.",
    "Khong tim thay dieu kien tien quyet": "Không tìm thấy điều kiện tiên quyết."
  };
  return translations[message] ?? message;
}
