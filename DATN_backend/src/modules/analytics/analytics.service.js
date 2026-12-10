
const mongoose = require("mongoose");
const CurriculumSemesterPlan = require(
    "../curriculums/curriculum-semester-plan.model"
);
const AcademicService = require("../academic/academic.service");
const StudentProfile = require("../students/student-profile.model");
const StudentSemesterProgress = require(
    "../academic/models/student-semester-progress.model"
);
const AcademicAlert = require("./academic-alert.model");
const config = require("./analytics.config");

const round = (value) => Number(value.toFixed(2));

// Lấy dữ liệu sinh viên và kết quả học tập
const getStudentData = async (studentId) => {
    if (!mongoose.isValidObjectId(studentId)) {
        const error = new Error("Student ID không hợp lệ");
        error.statusCode = 400;
        throw error;
    }

    const student = await StudentProfile.findById(studentId).lean();

    if (!student) {
        const error = new Error("Không tìm thấy sinh viên");
        error.statusCode = 404;
        throw error;
    }

    const records = await AcademicService.getConfirmedRecords(studentId);

    return { student, records };
};

const getSubjectId = (record) =>
    record.subject?._id?.toString() ||
    record.subject?.toString();

const getSemesterId = (record) =>
    record.semester?._id?.toString() ||
    record.semester?.toString();

// Lấy lần học mới nhất của từng môn
const getLatestAttempts = (records) => {
    const map = new Map();

    for (const record of records) {
        const subjectId = getSubjectId(record);
        if (!subjectId) continue;

        const old = map.get(subjectId);

        if (
            !old ||
            Number(record.attemptNumber || 0) >
                Number(old.attemptNumber || 0)
        ) {
            map.set(subjectId, record);
        }
    }

    return [...map.values()];
};

// Tính GPA theo tín chỉ
const calculateGPA = (records) => {
    const latest = getLatestAttempts(records);

    let totalPoints = 0;
    let totalCredits = 0;

    for (const record of latest) {
        if (record.includedInGPA !== true) continue;

        const grade = Number(record.gradePoint4);
        const credits = Number(record.creditsSnapshot);

        if (
            record.gradePoint4 == null ||
            !Number.isFinite(grade) ||
            !Number.isFinite(credits) ||
            credits <= 0
        ) {
            continue;
        }

        totalPoints += grade * credits;
        totalCredits += credits;
    }

    return {
        gpa: totalCredits > 0
            ? round(totalPoints / totalCredits)
            : null,
        totalPoints,
        totalCredits
    };
};

// 1. Thống kê GPA theo học kỳ
const getGPATrend = async (studentId) => {
    const { student, records } = await getStudentData(studentId);

    const semesterMap = new Map();

    for (const record of records) {
        const semesterId = getSemesterId(record);
        if (!semesterId) continue;

        if (!semesterMap.has(semesterId)) {
            semesterMap.set(semesterId, {
                semester: record.semester,
                records: []
            });
        }

        semesterMap.get(semesterId).records.push(record);
    }

    const trend = [];

    for (const [semesterId, item] of semesterMap) {
        const result = calculateGPA(item.records);

        trend.push({
            semesterId,
            semesterName:
                item.semester?.name ||
                item.semester?.semesterName ||
                null,
            semesterGPA: result.gpa,
            totalCredits: result.totalCredits
        });
    }

    const cumulative = calculateGPA(records);

    return {
        studentId: student._id,
        studentCode: student.studentCode,
        cumulativeGPA: cumulative.gpa,
        trend
    };
};

// 2. Phân tích điểm theo môn
const getSubjectAnalysis = async (studentId) => {
    const { student, records } = await getStudentData(studentId);

    const latest = getLatestAttempts(records);

    const subjects = latest.map(record => ({
        subjectId: getSubjectId(record),
        subjectCode:
            record.subject?.subjectCode ||
            record.subject?.code ||
            null,
        subjectName:
            record.subject?.subjectName ||
            record.subject?.name ||
            null,
        credits: Number(record.creditsSnapshot || 0),
        gradePoint4: record.gradePoint4,
        isPassed: record.isPassed,
        attemptNumber: record.attemptNumber
    }));

    return {
        studentId: student._id,
        totalSubjects: subjects.length,
        passedSubjects: subjects.filter(
            item => item.isPassed === true
        ).length,
        failedSubjects: subjects.filter(
            item => item.isPassed === false
        ).length,
        subjects
    };
};

// 3. Đánh giá nguy cơ học tập
const getAcademicRisk = async (studentId) => {
    const { student, records } = await getStudentData(studentId);

    const gpa = calculateGPA(records);
    const latest = getLatestAttempts(records);

    const failedSubjects = latest.filter(
        record => record.isPassed === false
    ).length;

    const reasons = [];
    let riskLevel = "low";

    if (gpa.gpa !== null && gpa.gpa < config.lowGPA) {
        reasons.push("GPA thấp hơn ngưỡng cảnh báo");

        riskLevel = gpa.gpa < config.severeGPA
            ? "high"
            : "medium";
    }

    if (failedSubjects > 0) {
        reasons.push(
            `Có ${failedSubjects} học phần chưa đạt`
        );

        if (riskLevel === "low") riskLevel = "medium";
    }

    return {
        studentId: student._id,
        currentGPA: gpa.gpa,
        failedSubjects,
        riskLevel,
        hasRisk: reasons.length > 0,
        reasons
    };
};

// 4. Cảnh báo thiếu tín chỉ

const getCreditWarning = async (studentId) => {
    const { student } = await getStudentData(studentId);
    const result = await AcademicService.getStudyProgress(studentId);

    const earnedCredits = Number(
        result.progress.earnedCredits || 0
    );

    const totalCreditsRequired = Number(
        result.curriculum.totalCreditsRequired || 0
    );

    const remainingCredits = Number(
        result.progress.remainingCredits || 0
    );

    const baseResult = {
        studentId: student._id,
        earnedCredits,
        totalCreditsRequired,
        remainingCredits,
        expectedCredits: null,
        missingCredits: null,
        hasWarning: false,
        assessmentStatus: "insufficient_data"
    };

    if (student.academicStatus !== "studying") {
        return {
            ...baseResult,
            note: "Sinh vien khong o trang thai dang hoc."
        };
    }

    if (!student.curriculumVersion) {
        return {
            ...baseResult,
            note: "Thieu phien ban CTDT."
        };
    }

    const completedProgresses = await StudentSemesterProgress.find({
        student: student._id,
        status: "completed"
    })
        .sort({ semesterNumber: 1 })
        .lean();

    if (completedProgresses.length === 0) {
        return {
            ...baseResult,
            completedSemesterCount: 0,
            note: "Chua co hoc ky hoan thanh de danh gia."
        };
    }

    const completedSemesterNumbers = completedProgresses.map(
        (progress) => progress.semesterNumber
    );

    const highestCompletedSemesterNumber = Math.max(
        ...completedSemesterNumbers
    );

    const missingCompletedSemesterNumbers = [];

    for (
        let semesterNumber = 1;
        semesterNumber <= highestCompletedSemesterNumber;
        semesterNumber++
    ) {
        if (!completedSemesterNumbers.includes(semesterNumber)) {
            missingCompletedSemesterNumbers.push(semesterNumber);
        }
    }

    if (missingCompletedSemesterNumbers.length > 0) {
        return {
            ...baseResult,
            completedSemesterNumbers,
            missingCompletedSemesterNumbers,
            note: "Du lieu hoc ky hoan thanh khong lien tuc tu hoc ky 1."
        };
    }

    const completedSemesterCount = highestCompletedSemesterNumber;

    const semesterPlans = await CurriculumSemesterPlan.find({
        curriculumVersion: student.curriculumVersion,
        semesterNumber: {
            $lte: completedSemesterCount
        }
    }).lean();

    const planBySemesterNumber = new Map();

    for (const semesterPlan of semesterPlans) {
        planBySemesterNumber.set(
            semesterPlan.semesterNumber,
            semesterPlan
        );
    }

    const missingSemesterNumbers = [];

    for (
        let semesterNumber = 1;
        semesterNumber <= completedSemesterCount;
        semesterNumber++
    ) {
        if (!planBySemesterNumber.has(semesterNumber)) {
            missingSemesterNumbers.push(semesterNumber);
        }
    }

    // Khong du lieu ke hoach cho mot hoc ky da hoan thanh
    // thi khong the ket luan sinh vien cham tien do.
    if (missingSemesterNumbers.length > 0) {
        return {
            ...baseResult,
            completedSemesterCount,
            missingSemesterNumbers,
            note: "Thieu ke hoach tin chi cho hoc ky da hoan thanh."
        };
    }

    const expectedCredits = semesterPlans
        .reduce(
            (sum, item) => sum + Number(item.expectedCredits || 0),
            0
        );

    const missingCredits = Math.max(
        0,
        expectedCredits - earnedCredits
    );

    return {
        ...baseResult,
        completedSemesterCount,
        expectedCredits,
        missingCredits,
        hasWarning: missingCredits > 0,
        assessmentStatus: "assessed",
        note:
            missingCredits > 0
                ? `Sinh vien cham ${missingCredits} tin chi so voi tien do du kien.`
                : "Sinh vien dap ung tien do tin chi du kien."
    };
};


// 5. Dự báo GPA
const forecastGPA = async (studentId, input = {}) => {
    const { records } = await getStudentData(studentId);

    const current = calculateGPA(records);

    const targetGPA = Number(input.targetGPA);
    const futureCredits = Number(input.futureCredits);

    if (
        input.targetGPA == null ||
        input.futureCredits == null ||
        !Number.isFinite(targetGPA) ||
        targetGPA < 0 ||
        targetGPA > 4 ||
        !Number.isInteger(futureCredits) ||
        futureCredits <= 0
    ) {
        const error = new Error(
            "targetGPA phải từ 0 đến 4 và futureCredits phải là số nguyên dương"
        );
        error.statusCode = 400;
        throw error;
    }

    const requiredAverage = (
        targetGPA * (current.totalCredits + futureCredits) -
        current.totalPoints
    ) / futureCredits;

    const maximumPossibleGPA = (
        current.totalPoints + 4 * futureCredits
    ) / (current.totalCredits + futureCredits);

    return {
        currentGPA: current.gpa,
        currentGPACredits: current.totalCredits,
        targetGPA,
        futureCredits,
        requiredAverageGPA: round(requiredAverage),
        maximumPossibleGPA: round(maximumPossibleGPA),
        achievable: requiredAverage <= 4,
        assumptions: [
            "Thang điểm GPA tối đa 4.0",
            "Các tín chỉ tương lai đều được tính vào GPA",
            "Không xét thay thế điểm khi học lại"
        ]
    };
};

// 6. Đề xuất kế hoạch cải thiện

// =====================================================
// 6. ĐỀ XUẤT KẾ HOẠCH CẢI THIỆN HỌC TẬP
// =====================================================

const getImprovementPlan = async (
    studentId,
    targetGPA
) => {

    // =================================================
    // 1. TRUY XUẤT DỮ LIỆU THỰC TẾ
    // =================================================

    const { student, records } =
        await getStudentData(studentId);

    const [
        progress,
        subjectAnalysis,
        creditWarning,
        alerts
    ] = await Promise.all([

        AcademicService.getStudyProgress(
            studentId
        ),

        getSubjectAnalysis(
            studentId
        ),

        getCreditWarning(
            studentId
        ),

        AcademicAlert.find({
            student: studentId,
            status: "active"
        })
            .sort({
                detectedAt: -1
            })
            .lean()

    ]);

    const current = calculateGPA(records);

    const currentGPA = current.gpa;

    const remainingCredits = Number(
        progress.progress.remainingCredits || 0
    );

    const earnedCredits = Number(
        progress.progress.earnedCredits || 0
    );

    const totalCreditsRequired = Number(
        progress.curriculum.totalCreditsRequired || 0
    );

    // =================================================
    // 2. XÁC ĐỊNH GPA MỤC TIÊU
    // =================================================

    let target;

    if (
        targetGPA == null ||
        targetGPA === ""
    ) {

        target = currentGPA == null

            ? config.defaultTargetGPA

            : round(
                Math.min(
                    4,
                    currentGPA + 0.2
                )
            );

    } else {

        target = Number(targetGPA);

    }

    if (
        !Number.isFinite(target) ||
        target < 0 ||
        target > 4
    ) {

        const error = new Error(
            "GPA mục tiêu phải nằm trong khoảng từ 0 đến 4"
        );

        error.statusCode = 400;

        throw error;

    }

    const improvementAmount =
        currentGPA == null

            ? null

            : round(
                target - currentGPA
            );

    let goalType = "initial";

    if (currentGPA !== null) {

        if (target > currentGPA) {

            goalType = "improve";

        } else if (target === currentGPA) {

            goalType = "maintain";

        } else {

            goalType = "minimum";

        }

    }

    // =================================================
    // 3. PHÂN TÍCH HỌC PHẦN
    // =================================================

    const totalSubjects =
        subjectAnalysis.totalSubjects;

    const passedSubjects =
        subjectAnalysis.passedSubjects;

    const failedSubjects =
        subjectAnalysis.failedSubjects;

    const passedRate = totalSubjects > 0

        ? round(
            passedSubjects /
            totalSubjects * 100
        )

        : null;

    // Học phần chưa đạt ở lần học mới nhất

    const failedCourses =
        subjectAnalysis.subjects.filter(
            item => item.isPassed === false
        );

    // Học phần đã đạt nhưng điểm dưới GPA mục tiêu

    const weakCourses =
        subjectAnalysis.subjects
            .filter(item =>

                item.isPassed === true &&

                item.gradePoint4 != null &&

                Number(item.gradePoint4) < target

            )
            .sort(
                (a, b) =>
                    Number(a.gradePoint4) -
                    Number(b.gradePoint4)
            );

    // =================================================
    // 4. TÍNH TOÁN DỰ BÁO GPA
    // =================================================

    let forecast = null;

    if (remainingCredits > 0) {

        forecast = await forecastGPA(
            studentId,
            {
                targetGPA: target,
                futureCredits: remainingCredits
            }
        );

    }

    // =================================================
    // 5. PHÂN TÍCH CẢNH BÁO HỌC VỤ
    // =================================================

    const attendanceAlerts =
        alerts.filter(
            alert =>
                alert.type ===
                "attendance_warning"
        );

    const examAlerts =
        alerts.filter(
            alert =>
                alert.type ===
                "exam_ineligible"
        );

    const highSeverityAlerts =
        alerts.filter(
            alert =>
                alert.severity === "high"
        );

    // =================================================
    // 6. ĐIỂM MẠNH CỦA SINH VIÊN
    // =================================================

    const strengths = [];

    if (
        currentGPA !== null &&
        currentGPA >= config.lowGPA
    ) {

        strengths.push({

            type: "gpa",

            title:
                "GPA đạt trên hoặc bằng ngưỡng cảnh báo",

            description:
                `GPA tích lũy hiện tại là ${currentGPA.toFixed(2)}/4.0.`

        });

    }

    if (
        totalSubjects > 0 &&
        passedSubjects === totalSubjects
    ) {

        strengths.push({

            type: "subjects",

            title:
                "Hoàn thành tốt các học phần đã có kết quả",

            description:
                `Đã đạt ${passedSubjects}/${totalSubjects} học phần.`

        });

    } else if (passedSubjects > 0) {

        strengths.push({

            type: "subjects",

            title:
                "Đã hoàn thành một số học phần",

            description:
                `Sinh viên đã đạt ${passedSubjects} học phần.`

        });

    }

    if (earnedCredits > 0) {

        strengths.push({

            type: "credits",

            title:
                "Đã tích lũy tín chỉ",

            description:
                `Đã tích lũy ${earnedCredits}/${totalCreditsRequired} tín chỉ theo chương trình đào tạo.`

        });

    }

    // =================================================
    // 7. CÁC VẤN ĐỀ CẦN QUAN TÂM
    // =====================================================

    const concerns = [];

    if (currentGPA === null) {

        concerns.push({

            type: "gpa",

            severity: "low",

            title:
                "Chưa có dữ liệu GPA",

            description:
                "Cần có kết quả học tập đã xác nhận để đánh giá chính xác."

        });

    } else if (currentGPA < config.lowGPA) {

        concerns.push({

            type: "gpa",

            severity:
                currentGPA < config.severeGPA

                    ? "high"

                    : "medium",

            title:
                "GPA dưới ngưỡng cảnh báo",

            description:
                `GPA hiện tại ${currentGPA.toFixed(2)} thấp hơn ngưỡng ${config.lowGPA}.`

        });

    }

    if (failedSubjects > 0) {

        concerns.push({

            type: "failed_subject",

            severity:
                failedSubjects >= 3

                    ? "high"

                    : "medium",

            title:
                "Có học phần chưa đạt",

            description:
                `Cần kiểm tra và lập kế hoạch học lại ${failedSubjects} học phần chưa đạt.`

        });

    }

    if (attendanceAlerts.length > 0) {

        concerns.push({

            type: "attendance_warning",

            severity:
                attendanceAlerts.some(
                    item =>
                        item.severity === "high"
                )

                    ? "high"

                    : "medium",

            title:
                "Cần cải thiện chuyên cần",

            description:
                `Có ${attendanceAlerts.length} cảnh báo chuyên cần đang hiệu lực.`

        });

    }

    if (examAlerts.length > 0) {

        concerns.push({

            type: "exam_ineligible",

            severity: "high",

            title:
                "Có cảnh báo không đủ điều kiện dự thi",

            description:
                `Có ${examAlerts.length} cảnh báo liên quan đến điều kiện dự thi.`

        });

    }

    if (
        creditWarning.assessmentStatus ===
            "assessed" &&
        creditWarning.hasWarning
    ) {

        concerns.push({

            type: "insufficient_credits",

            severity: "medium",

            title:
                "Chậm tiến độ tích lũy tín chỉ",

            description:
                `Đang thiếu ${creditWarning.missingCredits} tín chỉ so với tiến độ dự kiến.`

        });

    }

    if (
        creditWarning.assessmentStatus ===
        "insufficient_data"
    ) {

        concerns.push({

            type: "credit_assessment",

            severity: "low",

            title:
                "Chưa đủ dữ liệu đánh giá tiến độ học kỳ",

            description:
                "Chưa thể kết luận sinh viên có bị chậm tiến độ tín chỉ hay không."

        });

    }

    if (remainingCredits > 0) {

        concerns.push({

            type: "remaining_credits",

            severity: "low",

            title:
                "Cần tiếp tục tích lũy tín chỉ",

            description:
                `Còn ${remainingCredits} tín chỉ cần hoàn thành theo chương trình đào tạo.`

        });

    }

    if (forecast && !forecast.achievable) {

        concerns.push({

            type: "target_gpa",

            severity: "medium",

            title:
                "GPA mục tiêu chưa khả thi",

            description:
                `GPA tối đa có thể đạt theo giả định hiện tại là ${forecast.maximumPossibleGPA.toFixed(2)}.`

        });

    }

    // =================================================
    // 8. XÂY DỰNG KẾ HOẠCH HÀNH ĐỘNG
    // =================================================

    const actionPlan = [];

    if (examAlerts.length > 0) {

        actionPlan.push({

            type: "exam",

            priority: "high",

            title:
                "Kiểm tra điều kiện dự thi",

            description:
                "Liên hệ giảng viên hoặc phòng đào tạo để xác minh nguyên nhân và được hướng dẫn xử lý.",

            relatedCount:
                examAlerts.length

        });

    }

    if (attendanceAlerts.length > 0) {

        actionPlan.push({

            type: "attendance",

            priority: "high",

            title:
                "Cải thiện chuyên cần",

            description:
                "Tham gia đầy đủ các buổi học tiếp theo, kiểm tra tình trạng điểm danh và liên hệ giảng viên để được hướng dẫn xử lý cảnh báo.",

            relatedCount:
                attendanceAlerts.length

        });

    }

    if (failedCourses.length > 0) {

        actionPlan.push({

            type: "retake",

            priority: "high",

            title:
                "Lập kế hoạch học lại học phần chưa đạt",

            description:
                "Ưu tiên kiểm tra các học phần chưa đạt và đăng ký học lại theo quy định đào tạo.",

            subjects:
                failedCourses.map(item => ({

                    subjectId: item.subjectId,

                    subjectCode: item.subjectCode,

                    subjectName: item.subjectName,

                    credits: item.credits,

                    gradePoint4: item.gradePoint4

                }))

        });

    }

    if (
        currentGPA !== null &&
        currentGPA < config.lowGPA
    ) {

        actionPlan.push({

            type: "low_gpa",

            priority: "high",

            title:
                "Ưu tiên cải thiện GPA",

            description:
                "Rà soát các học phần có điểm thấp, xây dựng lịch ôn tập và trao đổi với cố vấn học tập."

        });

    }

    if (
        creditWarning.assessmentStatus ===
            "assessed" &&
        creditWarning.hasWarning
    ) {

        actionPlan.push({

            type: "credit_warning",

            priority: "high",

            title:
                "Bổ sung tín chỉ còn thiếu theo tiến độ",

            description:
                `Trao đổi với cố vấn học tập để xây dựng phương án bổ sung ${creditWarning.missingCredits} tín chỉ còn thiếu so với tiến độ dự kiến.`

        });

    }

    if (forecast) {

        if (forecast.achievable) {

            let title =
                "Hướng tới GPA mục tiêu";

            if (goalType === "improve") {

                title =
                    "Nâng cao GPA tích lũy";

            } else if (goalType === "maintain") {

                title =
                    "Duy trì GPA hiện tại";

            } else if (goalType === "minimum") {

                title =
                    "Đảm bảo ngưỡng GPA mục tiêu";

            }

            actionPlan.push({

                type: "gpa_target",

                priority: "medium",

                title,

                description:
                    `Để đạt GPA mục tiêu ${target.toFixed(2)}, cần đạt điểm trung bình khoảng ${Math.max(
                        0,
                        forecast.requiredAverageGPA
                    ).toFixed(2)} trong ${remainingCredits} tín chỉ còn lại theo giả định dự báo.`

            });

        } else {

            actionPlan.push({

                type: "adjust_target",

                priority: "medium",

                title:
                    "Điều chỉnh GPA mục tiêu",

                description:
                    `Mục tiêu ${target.toFixed(2)} vượt khả năng dự báo hiện tại. GPA tối đa theo giả định là ${forecast.maximumPossibleGPA.toFixed(2)}. Hãy điều chỉnh mục tiêu hoặc trao đổi với cố vấn về phương án cải thiện điểm.`

            });

        }

    }

    if (weakCourses.length > 0) {

        actionPlan.push({

            type: "weak_subjects",

            priority: "medium",

            title:
                "Rà soát các học phần có điểm dưới mục tiêu",

            description:
                "Xác định những nội dung kiến thức còn hạn chế và củng cố kiến thức nền tảng. Việc học cải thiện điểm cần tuân theo quy định của trường.",

            subjects:
                weakCourses.map(item => ({

                    subjectId: item.subjectId,

                    subjectCode: item.subjectCode,

                    subjectName: item.subjectName,

                    credits: item.credits,

                    gradePoint4: item.gradePoint4

                }))

        });

    }

    if (
        totalSubjects > 0 &&
        passedSubjects === totalSubjects
    ) {

        actionPlan.push({

            type: "maintain_results",

            priority: "low",

            title:
                "Duy trì tỷ lệ học phần đạt",

            description:
                "Tiếp tục duy trì phương pháp học tập hiệu quả, hoàn thành bài tập đúng hạn và chủ động ôn tập trước các kỳ thi."

        });

    }

    if (remainingCredits > 0) {

        actionPlan.push({

            type: "study_plan",

            priority: "medium",

            title:
                "Xây dựng kế hoạch tích lũy tín chỉ",

            description:
                `Phân bổ ${remainingCredits} tín chỉ còn lại theo chương trình đào tạo, điều kiện tiên quyết và khả năng học tập của bản thân.`

        });

    }

    if (actionPlan.length === 0) {

        actionPlan.push({

            type: "general",

            priority: "low",

            title:
                "Theo dõi kết quả học tập",

            description:
                "Tiếp tục cập nhật kết quả học tập và trao đổi với cố vấn học tập khi cần hỗ trợ."

        });

    }

    // Sắp xếp theo mức độ ưu tiên

    const priorityOrder = {

        high: 1,

        medium: 2,

        low: 3

    };

    actionPlan.sort(

        (a, b) =>

            priorityOrder[a.priority] -

            priorityOrder[b.priority]

    );

    // =================================================
    // 9. TRẢ VỀ KẾT QUẢ
    // =================================================

    return {

        studentId: student._id,

        currentGPA,

        targetGPA: target,

        improvementAmount,

        goalType,

        remainingCredits,

        forecast,

        academicSummary: {

            totalSubjects,

            passedSubjects,

            failedSubjects,

            passedRate,

            earnedCredits,

            totalCreditsRequired,

            remainingCredits,

            activeAlerts:
                alerts.length,

            highSeverityAlerts:
                highSeverityAlerts.length,

            attendanceAlerts:
                attendanceAlerts.length,

            examAlerts:
                examAlerts.length

        },

        strengths,

        concerns,

        weakCourses,

        actionPlan,

        // Giữ tương thích với Frontend cũ

        recommendations:
            actionPlan.map(
                item => item.description
            ),

        generatedAt:
            new Date().toISOString()

    };

};


module.exports = {
    getGPATrend,
    getSubjectAnalysis,
    getAcademicRisk,
    getCreditWarning,
    forecastGPA,
    getImprovementPlan
};
