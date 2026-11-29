
import { useEffect, useState } from "react";
import {
    UserRound,
    GraduationCap,
    Mail,
    Pencil,
    Save,
    X,
    CheckCircle2
} from "lucide-react";

import api from "../../services/api";
import { getError } from "../../utils/error";

// =====================================================
// KIỂU DỮ LIỆU
// =====================================================

interface StudentProfileData {
    studentCode: string;
    fullName: string;
    dateOfBirth?: string | null;
    gender?: string;
    phone?: string | null;
    address?: string | null;
    avatar?: string | null;
    cohort?: string;
    admissionYear?: number;
    academicStatus?: string;

    user?: string | {
        email?: string;
    };

    faculty?: {
        code?: string;
        name?: string;
    };

    major?: {
        code?: string;
        name?: string;
    };

    administrativeClass?: string | {
        classCode?: string;
        className?: string;
    };

    curriculum?: string | {
        curriculumCode?: string;
        name?: string;
    };

    curriculumVersion?: string | {
        versionCode?: string;
        name?: string;
        totalCreditsRequired?: number;
    };
}

interface ProfileForm {
    dateOfBirth: string;
    gender: string;
    phone: string;
    address: string;
}

// =====================================================
// HIỂN THỊ TIẾNG VIỆT
// =====================================================

const genderLabels: Record<string, string> = {
    male: "Nam",
    female: "Nữ",
    other: "Khác"
};

const statusLabels: Record<string, string> = {
    studying: "Đang học",
    reserved: "Bảo lưu",
    graduated: "Đã tốt nghiệp",
    suspended: "Đình chỉ",
    withdrawn: "Thôi học"
};

const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

// =====================================================
// COMPONENT HIỂN THỊ THÔNG TIN
// =====================================================

function InfoField({
    label,
    value
}: {
    label: string;
    value?: string | number | null;
}) {
    return (
        <div className="space-y-1">
            <p className="text-sm text-slate-500">
                {label}
            </p>

            <p className="font-medium text-slate-800">
                {value === null ||
                value === undefined ||
                value === ""
                    ? "Chưa cập nhật"
                    : value}
            </p>
        </div>
    );
}

// =====================================================
// TRANG HỒ SƠ SINH VIÊN
// =====================================================

export default function StudentProfile({
    email = ""
}: {
    email?: string;
}) {
    const [profile, setProfile] =
        useState<StudentProfileData | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);

    const [success, setSuccess] = useState("");
    const [saveError, setSaveError] = useState("");

    const [form, setForm] = useState<ProfileForm>({
        dateOfBirth: "",
        gender: "other",
        phone: "",
        address: ""
    });
// 1.Lấy hồ sơ sinh viên
useEffect(()=>{
    async function loadProfile()  {
        try{
            const reponse = await api.get(
                "/students/me"
            );
            setProfile(reponse.data.data);
        }catch(err){
            setError(getError(err));
        }finally{
            setLoading(false);
        }
    }
    void loadProfile();
},[]);
//2. Bat dau chinh sua ho so
function startEditing(){
    //kiem tra ho so ton tai hay chua
    if(!profile)return;
    //dua thong tin hien tai cua sinh vien vao form
    setForm({
        dateOfBirth:
            profile.dateOfBirth?.slice(0,10)??"",
        gender: profile.gender ?? "other",
        phone: profile.phone ?? "",
        address: profile.address ?? ""
    });
    setSuccess("");
    setSaveError("");
    setEditing(true);

}
//3. Huy chinh sua ho so
function cancelEditing(){
    //thoat che do chinh sua ma ko luu du lieu
    setEditing(false);
    setSaveError("");
}
//4. Cap nhat du lieu form
function updateField(
    field:keyof ProfileForm,
    value: string
){
    setForm((previous)=>({
        ...previous,
        [field]:value
    }));
}
//5.Luu thong tin ho so sinh vien 
async function saveProfile() {
    //ngan nguoi dung gui yeu cau nhieu lan 1 luc
    if(saving)return;
    //xoa thong bao cu
    setSaveError("");
    setSuccess("");
    const phone = form.phone.trim();
    const address = form.address.trim(); //loai bo khoang trang thua trong du lieu
    // lay ngay hien tai cua he thong
    const now = new Date();
    //chuyen ngay ve dinh dang YYYY
    const today=[
        now.getFullYear(),
        String(now.getMonth()+1).padStart(2,"0"),
        String(now.getDate()).padStart(2,"0")

    ].join("_");
    //kiem tra ngay sinh ko dc nam trong tuong lai
    if(
        form.dateOfBirth &&
        form.dateOfBirth > today
    ){
        setSaveError(
            'Ngay sinh khong duoc lon hon ngay hien tai.'
        );
        return;
    }
    // Kiem tra dinh dang so dien thoai
    if(
        phone &&
         !/^\+?[0-9]{9,15}$/.test(phone)
    ){
        setSaveError(
            "so dien thoai phai co tu 9 den 15 chu so."
        );
        return;
    }
    //kiem tra do dai cua dia chi
    if(address.length>500){
        setSaveError(
            "Dia chi nha ko duoc vuot qua 500 ky tu"
        );
        return;
    }
    //Bat trang thai dang luu du lieu
    setSaving(true);
    try{
        // GOi APi Path de cap nhat ho so sinh vien 
        const reponse=await api.patch(
            "/students/me",
            {
                dateOfBirth:
                    form.dateOfBirth || null,
                    gender: form.gender,
                    phone: phone || null,
                    address: address || null
            }
        );
        // cap nhat ho so tren giao dien
        // Bang du lieu moi tra ve tu back
        setProfile(reponse.data.data);
        //Thoat du liue chinh sua
        setEditing(false);
        //Hien thi thong bao cap nhat thanh cong
        setSuccess(
            "Cap nhat ho so ca nhan thanh cong!"
        );
    }catch (err){
        // Hien thi loi neu cap nhat that bai
        setSaveError(getError(err));
    }finally{
        //Ket thuc luu du liue
        setSaving(false);
    }
}
    // =================================================
    // TRẠNG THÁI LOADING
    // =================================================

    if (loading) {
        return (
            <div className="rounded-xl bg-white p-6">
                Đang tải hồ sơ sinh viên...
            </div>
        );
    }

    if (error || !profile) {
        return (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-600">
                {error || "Không tìm thấy hồ sơ sinh viên."}
            </div>
        );
    }

    const displayEmail =
        email ||
        (
            typeof profile.user === "object"
                ? profile.user?.email
                : ""
        ) ||
        "";

    // =================================================
    // GIAO DIỆN
    // =================================================

    return (
        <div className="space-y-6">

            {/* Tiêu đề */}

            <div>
                <h2 className="text-2xl font-semibold text-slate-800">
                    Hồ sơ sinh viên
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                    Thông tin cá nhân và thông tin đào tạo
                </p>
            </div>

            {/* Thông báo thành công */}

            {success && (
                <div
                    role="status"
                    className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-green-700"
                >
                    <CheckCircle2 size={20} />

                    <span className="flex-1">
                        {success}
                    </span>

                    <button
                        type="button"
                        onClick={() => setSuccess("")}
                        aria-label="Đóng thông báo"
                    >
                        <X size={18} />
                    </button>
                </div>
            )}

            {/* THÔNG TIN TỔNG QUAN */}

            <section className="rounded-xl border border-slate-200 bg-white p-6">

                <div className="flex flex-wrap items-center gap-5">

                    <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-blue-100">

                        {profile.avatar ? (
                            <img
                                src={profile.avatar}
                                alt="Ảnh đại diện"
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            <UserRound
                                size={42}
                                className="text-blue-600"
                            />
                        )}

                    </div>

                    <div className="space-y-2">

                        <h2 className="text-2xl font-semibold text-slate-800">
                            {profile.fullName}
                        </h2>

                        <p className="text-slate-500">
                            Mã sinh viên: {profile.studentCode}
                        </p>

                        <div className="flex items-center gap-2 text-sm text-slate-500">

                            <Mail size={16} />

                            {displayEmail || "Chưa cập nhật"}

                        </div>

                        <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-sm text-blue-700">
                            {statusLabels[
                                profile.academicStatus ?? ""
                            ] ?? "Chưa xác định"}
                        </span>

                    </div>

                </div>

            </section>

            {/* THÔNG TIN CÁ NHÂN */}

            <section className="rounded-xl border border-slate-200 bg-white p-6">

                {/* Tiêu đề và nút chỉnh sửa */}

                <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">

                    <div className="flex items-center gap-3">

                        <UserRound className="text-blue-600" />

                        <h3 className="text-lg font-semibold">
                            Thông tin cá nhân
                        </h3>

                    </div>

                    {!editing && (
                        <button
                            type="button"
                            onClick={startEditing}
                            className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-100"
                        >
                            <Pencil size={16} />

                            Chỉnh sửa
                        </button>
                    )}

                </div>

                {/* Lỗi khi cập nhật */}

                {saveError && (
                    <div
                        role="alert"
                        className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600"
                    >
                        {saveError}
                    </div>
                )}

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">

                    {/* Họ và tên */}

                    <InfoField
                        label="Họ và tên"
                        value={profile.fullName}
                    />

                    {/* Mã sinh viên */}

                    <InfoField
                        label="Mã sinh viên"
                        value={profile.studentCode}
                    />

                    {/* Ngày sinh */}

                    {editing ? (
                        <label className="space-y-2">

                            <span className="text-sm text-slate-500">
                                Ngày sinh
                            </span>

                            <input
                                type="date"
                                className={inputClass}
                                value={form.dateOfBirth}
                                disabled={saving}
                                onChange={(e) =>
                                    updateField(
                                        "dateOfBirth",
                                        e.target.value
                                    )
                                }
                            />

                        </label>
                    ) : (
                        <InfoField
                            label="Ngày sinh"
                            value={
                                profile.dateOfBirth
                                    ? new Date(
                                        profile.dateOfBirth
                                    ).toLocaleDateString(
                                        "vi-VN",
                                        { timeZone: "UTC" }
                                    )
                                    : null
                            }
                        />
                    )}

                    {/* Giới tính */}

                    {editing ? (
                        <label className="space-y-2">

                            <span className="text-sm text-slate-500">
                                Giới tính
                            </span>

                            <select
                                className={inputClass}
                                value={form.gender}
                                disabled={saving}
                                onChange={(e) =>
                                    updateField(
                                        "gender",
                                        e.target.value
                                    )
                                }
                            >
                                <option value="male">
                                    Nam
                                </option>

                                <option value="female">
                                    Nữ
                                </option>

                                <option value="other">
                                    Khác
                                </option>

                            </select>

                        </label>
                    ) : (
                        <InfoField
                            label="Giới tính"
                            value={
                                genderLabels[
                                    profile.gender ?? ""
                                ]
                            }
                        />
                    )}

                    {/* Email */}

                    <InfoField
                        label="Email"
                        value={displayEmail}
                    />

                    {/* Số điện thoại */}

                    {editing ? (
                        <label className="space-y-2">

                            <span className="text-sm text-slate-500">
                                Số điện thoại
                            </span>

                            <input
                                type="tel"
                                className={inputClass}
                                value={form.phone}
                                maxLength={16}
                                disabled={saving}
                                placeholder="Nhập số điện thoại"
                                onChange={(e) =>
                                    updateField(
                                        "phone",
                                        e.target.value
                                    )
                                }
                            />

                        </label>
                    ) : (
                        <InfoField
                            label="Số điện thoại"
                            value={profile.phone}
                        />
                    )}

                    {/* Địa chỉ */}

                    <div className="md:col-span-2 lg:col-span-3">

                        {editing ? (
                            <label className="space-y-2">

                                <span className="text-sm text-slate-500">
                                    Địa chỉ
                                </span>

                                <textarea
                                    className={inputClass}
                                    rows={3}
                                    maxLength={500}
                                    disabled={saving}
                                    value={form.address}
                                    placeholder="Nhập địa chỉ hiện tại"
                                    onChange={(e) =>
                                        updateField(
                                            "address",
                                            e.target.value
                                        )
                                    }
                                />

                                <span className="text-xs text-slate-400">
                                    {form.address.length}/500 ký tự
                                </span>

                            </label>
                        ) : (
                            <InfoField
                                label="Địa chỉ"
                                value={profile.address}
                            />
                        )}

                    </div>

                </div>

                {/* NÚT LƯU VÀ HỦY */}

                {editing && (
                    <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5">

                        <button
                            type="button"
                            disabled={saving}
                            onClick={cancelEditing}
                            className="flex items-center gap-2 rounded-lg border border-slate-300 px-5 py-2.5 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                        >
                            <X size={17} />

                            Hủy
                        </button>

                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => void saveProfile()}
                            className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                            <Save size={17} />

                            {saving
                                ? "Đang lưu..."
                                : "Lưu thay đổi"}

                        </button>

                    </div>
                )}

            </section>

            {/* THÔNG TIN ĐÀO TẠO */}

            <section className="rounded-xl border border-slate-200 bg-white p-6">

                <div className="mb-6 flex items-center gap-3 border-b border-slate-200 pb-4">

                    <GraduationCap className="text-blue-600" />

                    <h3 className="text-lg font-semibold">
                        Thông tin đào tạo
                    </h3>

                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">

                    <InfoField
                        label="Khoa"
                        value={profile.faculty?.name}
                    />

                    <InfoField
                        label="Ngành"
                        value={profile.major?.name}
                    />

                    <InfoField
                        label="Lớp hành chính"
                        value={
                            typeof profile.administrativeClass === "object"
                                ? profile.administrativeClass?.className
                                : profile.administrativeClass
                                    ? "Chưa có thông tin chi tiết"
                                    : null
                        }
                    />

                    <InfoField
                        label="Khóa tuyển sinh"
                        value={profile.cohort}
                    />

                    <InfoField
                        label="Năm nhập học"
                        value={profile.admissionYear}
                    />

                    <InfoField
                        label="Trạng thái học tập"
                        value={
                            statusLabels[
                                profile.academicStatus ?? ""
                            ]
                        }
                    />

                    <InfoField
                        label="Chương trình đào tạo"
                        value={
                            typeof profile.curriculum === "object"
                                ? profile.curriculum?.name
                                : profile.curriculum
                                    ? "Chưa có thông tin chi tiết"
                                    : null
                        }
                    />

                    <InfoField
                        label="Phiên bản chương trình"
                        value={
                            typeof profile.curriculumVersion === "object"
                                ? profile.curriculumVersion?.versionCode
                                : profile.curriculumVersion
                                    ? "Chưa có thông tin chi tiết"
                                    : null
                        }
                    />

                    <InfoField
                        label="Tín chỉ yêu cầu tốt nghiệp"
                        value={
                            typeof profile.curriculumVersion === "object"
                                ? profile.curriculumVersion?.totalCreditsRequired
                                : null
                        }
                    />

                </div>

            </section>

        </div>
    );
}
