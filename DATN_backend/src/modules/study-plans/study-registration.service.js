const StudyPlan = require("./models/study-plan.model");
const ElectiveService = require(
    "./study-elective.service"
);
const PlannedCourse = require("./models/planned-course.model");

const StudyPlanService = require("./study-plan.service");
const mongoose = require("mongoose");

const StudentProfile = require(
    "../students/student-profile.model"
);

const AcademicService = require(
    "../academic/academic.service"
);

const CurriculumSubject = require(
    "../curriculums/curriculum-subject.model"
);
const Subject = require("../academic/models/subject.model");

// =====================================================
// 1. HÀM HỖ TRỢ
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const round = value => Number(value.toFixed(2));

const getSubjectId = record =>
    record.subject?._id?.toString() ||
    record.subject?.toString();

// =====================================================
// 2. LẤY KẾT QUẢ HỌC TẬP MỚI NHẤT
// =====================================================

const getStudentData = async studentId => {

    if (!mongoose.isValidObjectId(studentId)) {
        throw createError("Student ID không hợp lệ");
    }

    const student = await StudentProfile
        .findById(studentId)
        .lean();

    if (!student) {
        throw createError(
            "Không tìm thấy sinh viên",
            404
        );
    }

    const records =
        await AcademicService.getConfirmedRecords(
            studentId
        );

    const latestMap = new Map();

    for (const record of records) {

        const subjectId = getSubjectId(record);

        if (!subjectId) continue;

        const oldRecord = latestMap.get(subjectId);

        if (
            !oldRecord ||
            Number(record.attemptNumber || 0) >
            Number(oldRecord.attemptNumber || 0)
        ) {
            latestMap.set(subjectId, record);
        }
    }

    return {
        student,
        records: [...latestMap.values()]
    };
};

// =====================================================
// 3. TÍNH GPA HIỆN TẠI
// =====================================================

const calculateGPA = records => {

    let totalPoints = 0;
    let totalCredits = 0;

    for (const record of records) {

        if (record.includedInGPA !== true) {
            continue;
        }

        const grade = Number(record.gradePoint4);

        const credits = Number(
            record.creditsSnapshot
        );

        if (
            record.gradePoint4 == null ||
            !Number.isFinite(grade) ||
            grade < 0 ||
            grade > 4 ||
            !Number.isFinite(credits) ||
            credits <= 0
        ) {
            continue;
        }

        totalPoints += grade * credits;

        totalCredits += credits;
    }

    return {

        currentGPA:
            totalCredits > 0
                ? round(totalPoints / totalCredits)
                : null,

        totalPoints,

        totalCredits

    };
};

// =====================================================
// 4. MÔ PHỎNG THAY THẾ ĐIỂM
// =====================================================

const simulateReplacement = (
    current,
    record,
    targetGrade
) => {

    const previousGrade = Number(
        record.gradePoint4
    );

    const credits = Number(
        record.creditsSnapshot
    );

    if (
        record.includedInGPA !== true ||
        record.gradePoint4 == null ||
        !Number.isFinite(previousGrade) ||
        previousGrade < 0 ||
        previousGrade > 4 ||
        !Number.isFinite(credits) ||
        credits <= 0 ||
        current.totalCredits <= 0
    ) {
        return null;
    }

    const newTotalPoints =

        current.totalPoints -

        previousGrade * credits +

        targetGrade * credits;

    const projectedGPA =
        newTotalPoints / current.totalCredits;

    const currentGPA =
        current.totalPoints / current.totalCredits;

    return {

        projectedGPA: round(projectedGPA),

        improvement: round(
            projectedGPA - currentGPA
        )

    };
};

// =====================================================
// 5. DANH SÁCH HỌC PHẦN CẦN XEM XÉT
// =====================================================

const getRegistrationCandidates = async studentId => {

    const { student, records } =
        await getStudentData(studentId);

    const current = calculateGPA(records);

    // Sử dụng cùng điều kiện CTĐT
    // với study-plan.service.js hiện tại

    const curriculumSubjects = student.curriculum

        ? await CurriculumSubject.find(
        ElectiveService.getCurriculumFilter(student)
    )
            .select("subject")
            .lean()

        : [];

    const curriculumSubjectIds = new Set(

        curriculumSubjects
            .filter(item => item.subject)
            .map(item => String(item.subject))

    );

    const retakeCourses = [];

    const improvementCourses = [];

    for (const record of records) {

        const subjectId = getSubjectId(record);

        if (
            !curriculumSubjectIds.has(subjectId)
        ) {
            continue;
        }

        const grade = record.gradePoint4;

        const credits = Number(
            record.creditsSnapshot || 0
        );

        const simulation = simulateReplacement(
            current,
            record,
            4
        );

        const course = {

            subjectId,

            academicRecordId: record._id,

            subjectCode:
                record.subject?.subjectCode ||
                record.subject?.code ||
                null,

            subjectName:
                record.subject?.subjectName ||
                record.subject?.name ||
                null,

            credits,

            previousGradePoint4: grade,

            isPassed: record.isPassed,

            attemptNumber: record.attemptNumber,

            includedInGPA:
                record.includedInGPA === true,

            maximumProjectedGPA:
                simulation?.projectedGPA ?? null,

            maximumGPAImprovement:
                simulation?.improvement ?? null,

            eligibilityStatus:
                "requires_review"

        };

        // Học phần chưa đạt

        if (record.isPassed === false) {

            retakeCourses.push({

                ...course,

                registrationType: "retake",

                recommendation:
                    "Xem xét học lại học phần chưa đạt"

            });

            continue;
        }

        // Học phần đã đạt nhưng còn
        // khả năng tăng điểm GPA

        if (
            record.isPassed === true &&
            record.includedInGPA === true &&
            grade != null &&
            Number.isFinite(Number(grade)) &&
            Number(grade) >= 0 &&
            Number(grade) < 4
        ) {

            improvementCourses.push({

                ...course,

                registrationType: "improvement",

                recommendation:
                    "Có thể xem xét học cải thiện điểm"

            });

        }

    }

    // Ưu tiên học phần có tiềm năng tăng GPA cao

    const sortByImpact = (a, b) =>

        (b.maximumGPAImprovement ?? -1) -

        (a.maximumGPAImprovement ?? -1);

    retakeCourses.sort(sortByImpact);

    improvementCourses.sort(sortByImpact);

    return {

        studentId: student._id,

        studentCode: student.studentCode,

        currentGPA: current.currentGPA,

        currentGPACredits: current.totalCredits,

        hasCurriculum: Boolean(student.curriculum),

        summary: {

            retakeCount: retakeCourses.length,

            improvementCount:
                improvementCourses.length,

            totalCandidates:
                retakeCourses.length +
                improvementCourses.length

        },

        retakeCourses,

        improvementCourses,

        note:
            "Danh sách chỉ mang tính đề xuất. " +
            "Điều kiện đăng ký chính thức cần " +
            "được kiểm tra theo quy chế đào tạo."

    };

};

// =====================================================
// 6. DỰ BÁO GPA SAU KHI HỌC CẢI THIỆN
// =====================================================

const forecastImprovementGPA = async (
    studentId,
    data
) => {

    const {
        subjectId,
        targetGradePoint4
    } = data;

    if (!mongoose.isValidObjectId(subjectId)) {
        throw createError(
            "Subject ID không hợp lệ"
        );
    }

    const targetGrade = Number(
        targetGradePoint4
    );

    if (
        targetGradePoint4 == null ||
        !Number.isFinite(targetGrade) ||
        targetGrade < 0 ||
        targetGrade > 4
    ) {
        throw createError(
            "Điểm mục tiêu phải từ 0 đến 4"
        );
    }

    const { student, records } =
        await getStudentData(studentId);

    const record = records.find(

        item =>
            getSubjectId(item) === String(subjectId)

    );

    if (!record) {
        throw createError(
            "Không tìm thấy kết quả học tập đã xác nhận",
            404
        );
    }

    if (
        !student.curriculum ||
        !await CurriculumSubject.exists({
            ...ElectiveService.getCurriculumFilter(student),
        subject: subjectId
    })
    ) {
        throw createError(
            "Học phần không thuộc chương trình đào tạo"
        );
    }

    const current = calculateGPA(records);

    const simulation = simulateReplacement(

        current,

        record,

        targetGrade

    );

    if (!simulation) {
        throw createError(
            "Chưa đủ dữ liệu để mô phỏng thay thế điểm"
        );
    }

    const previousGrade = Number(
        record.gradePoint4
    );

    return {

        studentId,

        subjectId,

        subjectCode:
            record.subject?.subjectCode || null,

        subjectName:
            record.subject?.subjectName || null,

        credits: Number(record.creditsSnapshot),

        currentGPA: current.currentGPA,

        currentGPACredits: current.totalCredits,

        previousGradePoint4: previousGrade,

        targetGradePoint4: targetGrade,

        projectedGPA:
            simulation.projectedGPA,

        improvement:
            simulation.improvement,

        isImprovement:
            targetGrade > previousGrade,

        calculationType:
            "hypothetical_grade_replacement",

        assumptions: [

            "Sử dụng thang điểm GPA 4.0",

            "Giả định điểm mới thay thế điểm cũ",

            "Tổng số tín chỉ tính GPA không đổi",

            "Các kết quả học phần khác không thay đổi",

            "Không làm thay đổi điểm chính thức"

        ]

    };

};

// =====================================================
// 7. KIỂM TRA KẾ HOẠCH HỌC TẬP
// =====================================================

const getRegistrationPlan = async (
    studentId,
    studyPlanId
) => {

    if (
        !mongoose.isValidObjectId(studentId) ||
        !mongoose.isValidObjectId(studyPlanId)
    ) {
        throw createError("ID không hợp lệ");
    }

    const plan = await StudyPlan.findOne({

        _id: studyPlanId,

        student: studentId

    });

    if (!plan) {
        throw createError(
            "Không tìm thấy kế hoạch học tập",
            404
        );
    }

    return plan;

};

const ensureRegistrationEditable = plan => {

    if (
        ["completed", "cancelled"]
            .includes(plan.status)
    ) {
        throw createError(
            "Kế hoạch học tập đã kết thúc"
        );
    }

};

// =====================================================
// 8. KIỂM TRA HỌC PHẦN ĐĂNG KÝ
// =====================================================


const validateRegistrationCandidate = async (
    studentId,
    subjectId,
    registrationType,
    targetGradePoint4
) => {
    if (!await Subject.exists({ _id: subjectId, status: "active" })) throw createError("Môn học không tồn tại hoặc đã ngừng hoạt động", 409);

    // ============================================
    // HOC PHAN TU CHON
    // ============================================

    if (registrationType === "elective") {

        const result =
            await ElectiveService.getElectiveCandidates(
                studentId
            );

        const candidate = result.courses.find(
            item =>
                String(item.subjectId) ===
                String(subjectId)
        );

        if (!candidate) {
            throw createError(
                "Học phần không thuộc danh sách " +
                "tự chọn phù hợp"
            );
        }

        if (!candidate.meetsPrerequisites) {
            throw createError(
                "Sinh viên chưa hoàn thành " +
                "các học phần tiên quyết"
            );
        }

        if (
            !Number.isFinite(candidate.credits) ||
            candidate.credits <= 0
        ) {
            throw createError(
                "Số tín chỉ không hợp lệ"
            );
        }

        return {

            ...candidate,

            academicRecordId: null,

            previousGradePoint4: null

        };
    }

    // ============================================
    // HOC LAI VA HOC CAI THIEN
    // ============================================

    const candidates =
        await getRegistrationCandidates(
            studentId
        );

    const list =
        registrationType === "retake"

            ? candidates.retakeCourses

            : registrationType === "improvement"

                ? candidates.improvementCourses

                : [];

    const candidate = list.find(
        item =>
            String(item.subjectId) ===
            String(subjectId)
    );

    if (!candidate) {
        throw createError(
            "Học phần không phù hợp " +
            "với hình thức đăng ký"
        );
    }

    const target = Number(targetGradePoint4);

    if (
        targetGradePoint4 == null ||
        !Number.isFinite(target) ||
        target < 0 ||
        target > 4
    ) {
        throw createError(
            "Điểm mục tiêu phải từ 0 đến 4"
        );
    }

    if (
        registrationType === "improvement" &&
        target <= Number(
            candidate.previousGradePoint4
        )
    ) {
        throw createError(
            "Điểm mục tiêu phải cao hơn điểm hiện tại"
        );
    }

    if (
        !Number.isFinite(candidate.credits) ||
        candidate.credits <= 0
    ) {
        throw createError(
            "Thông tin tín chỉ không hợp lệ"
        );
    }

    return candidate;

};


// =====================================================
// 9. TẠO YÊU CẦU ĐĂNG KÝ
// =====================================================

const createRegistration = async (
    studentId,
    studyPlanId,
    data
) => {

    const plan = await getRegistrationPlan(
        studentId,
        studyPlanId
    );

    ensureRegistrationEditable(plan);

    const candidate =
        await validateRegistrationCandidate(

            studentId,

            data.subjectId,

            data.registrationType,

            data.targetGradePoint4

        );

    const existing = await PlannedCourse.findOne({

        studyPlan: plan._id,

        subject: data.subjectId

    });

    if (existing) {
        throw createError(
            "Học phần đã tồn tại trong kế hoạch. " +
            "Vui lòng kiểm tra yêu cầu trước đó.",
            409
        );
    }

    let registration;

    try {

        registration = await PlannedCourse.create({

            studyPlan: plan._id,

            subject: candidate.subjectId,

            creditsSnapshot: candidate.credits,

            registrationType: data.registrationType,

            previousAcademicRecord:
                candidate.academicRecordId,

            previousGradePoint4:
                candidate.previousGradePoint4,

            targetGradePoint4:
                data.targetGradePoint4,

            registrationReason:
                data.registrationReason,

            note: data.note || "",

            status: "planned"

        });

    } catch (error) {

        if (error.code === 11000) {
            throw createError(
                "Học phần đã tồn tại trong kế hoạch",
                409
            );
        }

        throw error;

    }

    await StudyPlanService
        .recalculatePlannedCredits(plan._id);

    return registration.populate("subject");

};

// =====================================================
// 10. LẤY DANH SÁCH YÊU CẦU
// =====================================================

const getRegistrations = async (
    studentId,
    studyPlanId
) => {

    const plan = await getRegistrationPlan(

        studentId,

        studyPlanId

    );

    return PlannedCourse.find({

        studyPlan: plan._id,

        registrationType: {
    $in: [
        "retake",
        "improvement",
        "elective"
    ]
}

    })
        .populate(
            "subject",
            "subjectCode subjectName credits"
        )
        .sort({
            createdAt: -1
        })
        .lean();

};

// =====================================================
// 11. LẤY CHI TIẾT YÊU CẦU
// =====================================================

const getRegistration = async (
    studentId,
    studyPlanId,
    registrationId
) => {
    const plan = await getRegistrationPlan(
        studentId,
        studyPlanId
    );

    if (!mongoose.isValidObjectId(registrationId)) {
        throw createError(
            "Registration ID không hợp lệ"
        );
    }

    const registration = await PlannedCourse.findOne({
        _id: registrationId,

        studyPlan: plan._id,

        registrationType: {
            $in: [
                "retake",
                "improvement",
                "elective"
            ]
        }
    });

    if (!registration) {
        throw createError(
            "Không tìm thấy yêu cầu đăng ký",
            404
        );
    }

    return registration;
};


// =====================================================
// 12. CẬP NHẬT TRẠNG THÁI AN TOÀN
// =====================================================

const changeRegistrationStatus = async (
    registration,
    expectedStatus,
    changes
) => {

    const updated =
        await PlannedCourse.findOneAndUpdate(

            {

                _id: registration._id,

                studyPlan: registration.studyPlan,

                status: expectedStatus

            },

            {
                $set: changes
            },

            {
                new: true,

                runValidators: true
            }

        );

    if (!updated) {
        throw createError(
            "Trạng thái yêu cầu đã thay đổi. " +
            "Vui lòng tải lại dữ liệu.",
            409
        );
    }

    await StudyPlanService
        .recalculatePlannedCredits(
            registration.studyPlan
        );

    return updated.populate("subject");

};

// =====================================================
// 13. SINH VIÊN GỬI XÉT DUYỆT
// =====================================================

const submitRegistration = async (
    studentId,
    studyPlanId,
    registrationId
) => {

    const plan = await getRegistrationPlan(

        studentId,

        studyPlanId

    );

    ensureRegistrationEditable(plan);

    const registration =
        await getRegistration(

            studentId,

            studyPlanId,

            registrationId

        );

    if (registration.status !== "planned") {
        throw createError(
            "Chỉ được gửi yêu cầu ở trạng thái bản nháp"
        );
    }

    const candidate =
        await validateRegistrationCandidate(

            studentId,

            registration.subject,

            registration.registrationType,

            registration.targetGradePoint4

        );

    if (
        String(candidate.academicRecordId) !==
        String(registration.previousAcademicRecord)
    ) {
        throw createError(
            "Kết quả học tập đã thay đổi. " +
            "Cần cập nhật lại yêu cầu.",
            409
        );
    }

    return changeRegistrationStatus(

        registration,

        "planned",

        {

            status: "pending",

            submittedAt: new Date(),

            reviewedBy: null,

            reviewedAt: null,

            reviewerComment: "",

            rejectionReason: ""

        }

    );

};

// =====================================================
// 14. CỐ VẤN XÉT DUYỆT
// =====================================================

const reviewRegistration = async (
    studentId,
    studyPlanId,
    registrationId,
    reviewerId,
    data
) => {

    const plan = await getRegistrationPlan(

        studentId,

        studyPlanId

    );

    ensureRegistrationEditable(plan);

    if (!mongoose.isValidObjectId(reviewerId)) {
        throw createError(
            "Người xét duyệt không hợp lệ",
            403
        );
    }

    const registration =
        await getRegistration(

            studentId,

            studyPlanId,

            registrationId

        );

    if (registration.status !== "pending") {
        throw createError(
            "Yêu cầu không ở trạng thái chờ xét duyệt",
            409
        );
    }

    if (
        !["approved", "rejected"]
            .includes(data.status)
    ) {
        throw createError(
            "Trạng thái xét duyệt không hợp lệ"
        );
    }

    if (
        data.status === "rejected" &&
        !data.rejectionReason?.trim()
    ) {
        throw createError(
            "Vui lòng nhập lý do từ chối"
        );
    }

    // Kiểm tra lại dữ liệu trước khi đồng ý
    if (data.status === "approved") {

        if (data.policyChecked !== true) {
            throw createError(
                "Cần xác nhận đã kiểm tra quy chế đào tạo"
            );
        }

        const candidate =
            await validateRegistrationCandidate(

                studentId,

                registration.subject,

                registration.registrationType,

                registration.targetGradePoint4

            );

        if (
            String(candidate.academicRecordId) !==
            String(registration.previousAcademicRecord)
        ) {
            throw createError(
                "Kết quả học tập đã thay đổi, " +
                "không thể phê duyệt yêu cầu cũ",
                409
            );
        }

    }

    return changeRegistrationStatus(

        registration,

        "pending",

        {

            status: data.status,

            reviewedBy: reviewerId,

            reviewedAt: new Date(),

            reviewerComment:
                data.reviewerComment || "",

            rejectionReason:
                data.status === "rejected"

                    ? data.rejectionReason.trim()

                    : ""

        }

    );

};

// =====================================================
// 15. SINH VIÊN RÚT YÊU CẦU
// =====================================================

const cancelRegistration = async (
    studentId,
    studyPlanId,
    registrationId
) => {

    const plan = await getRegistrationPlan(

        studentId,

        studyPlanId

    );

    ensureRegistrationEditable(plan);

    const registration =
        await getRegistration(

            studentId,

            studyPlanId,

            registrationId

        );

    if (
        !["planned", "pending"]
            .includes(registration.status)
    ) {
        throw createError(
            "Không thể hủy yêu cầu ở trạng thái hiện tại"
        );
    }

    return changeRegistrationStatus(

        registration,

        registration.status,

        {
            status: "cancelled"
        }

    );

};

// =====================================================
// 16. CHỈNH SỬA VÀ TẠO LẠI BẢN NHÁP
// =====================================================

const editRegistration = async (
    studentId,
    studyPlanId,
    registrationId,
    data
) => {

    const plan = await getRegistrationPlan(

        studentId,

        studyPlanId

    );

    ensureRegistrationEditable(plan);

    const registration =
        await getRegistration(

            studentId,

            studyPlanId,

            registrationId

        );

    if (
        !["planned", "rejected", "cancelled"]
            .includes(registration.status)
    ) {
        throw createError(
            "Không thể sửa yêu cầu đang chờ duyệt " +
            "hoặc đã được phê duyệt"
        );
    }

    const target =
        data.targetGradePoint4 ??
        registration.targetGradePoint4;

    const reason =
        data.registrationReason ??
        registration.registrationReason;

    if (!reason?.trim()) {
        throw createError(
            "Vui lòng nhập lý do đăng ký"
        );
    }

    const candidate =
        await validateRegistrationCandidate(

            studentId,

            registration.subject,

            registration.registrationType,

            target

        );

    return changeRegistrationStatus(

        registration,

        registration.status,

        {

            status: "planned",

            previousAcademicRecord:
                candidate.academicRecordId,

            previousGradePoint4:
                candidate.previousGradePoint4,

            creditsSnapshot:
                candidate.credits,

            targetGradePoint4: target,

            registrationReason: reason.trim(),

            note:
                data.note ?? registration.note,

            submittedAt: null,

            reviewedBy: null,

            reviewedAt: null,

            reviewerComment: "",

            rejectionReason: ""

        }

    );

};

// =====================================================
// EXPORT
// =====================================================

module.exports = {

    getRegistrationCandidates,

    forecastImprovementGPA,

    createRegistration,

    getRegistrations,

    getRegistration,

    submitRegistration,

    reviewRegistration,

    cancelRegistration,

    editRegistration

};
