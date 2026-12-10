
const mongoose = require("mongoose");

const StudentProfile = require(
    "../students/student-profile.model"
);

const CurriculumSubject = require(
    "../curriculums/curriculum-subject.model"
);

const Prerequisite = require(
    "../curriculums/prerequisite.model"
);

const AcademicService = require(
    "../academic/academic.service"
);

// =====================================================
// 1. HAM HO TRO
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const getSubjectId = record =>
    String(
        record.subject?._id ||
        record.subject ||
        ""
    );

// =====================================================
// 2. XAC DINH CHUONG TRINH DAO TAO CUA SINH VIEN
// =====================================================

const getCurriculumFilter = student => {

    if (!student.curriculum) {
        throw createError(
            "Sinh viên chưa được gán chương trình đào tạo"
        );
    }

    return {

        curriculum: student.curriculum,

        curriculumVersion:
            student.curriculumVersion || null

    };
};

// =====================================================
// 3. LAY DANH SACH HOC PHAN TU CHON
// =====================================================

const getElectiveCandidates = async studentId => {

    if (!mongoose.isValidObjectId(studentId)) {
        throw createError(
            "Student ID không hợp lệ"
        );
    }

    const student = await StudentProfile
        .findById(studentId)
        .select(
            "studentCode curriculum curriculumVersion"
        )
        .lean();

    if (!student) {
        throw createError(
            "Không tìm thấy sinh viên",
            404
        );
    }

    if (!student.curriculumVersion) throw createError("Sinh viên chưa được gán phiên bản chương trình đào tạo", 422);

    const curriculumFilter =
        getCurriculumFilter(student);

    const [curriculumSubjects, records, rules] =
        await Promise.all([

            CurriculumSubject.find({

                ...curriculumFilter,

                isRequired: false,

                requirementType: "normal"

            })
                .populate(
                    "subject",
                    "subjectCode subjectName credits"
                )
                .populate(
                    "prerequisites",
                    "subjectCode subjectName"
                )
                .lean(),

            AcademicService.getConfirmedRecords(
                studentId
            ),

            student.curriculumVersion

                ? Prerequisite.find({

                    curriculumVersion:
                        student.curriculumVersion

                })
                    .populate(
                        "prerequisiteSubject",
                        "subjectCode subjectName"
                    )
                    .lean()

                : Promise.resolve([])

        ]);

    // Lay ket qua moi nhat cua tung hoc phan

    const latestRecords = new Map();

    for (const record of records) {

        const subjectId = getSubjectId(record);

        if (!subjectId) continue;

        const previous = latestRecords.get(
            subjectId
        );

        if (
            !previous ||
            Number(record.attemptNumber || 0) >
            Number(previous.attemptNumber || 0)
        ) {
            latestRecords.set(
                subjectId,
                record
            );
        }

    }

    const passedSubjectIds = new Set(

        [...latestRecords.entries()]

            .filter(
                ([id, record]) =>
                    record.isPassed === true
            )

            .map(([id]) => id)

    );

    const courses = [];

    for (const item of curriculumSubjects) {

        if (!item.subject) continue;

        const subjectId = String(
            item.subject._id
        );

        // Hoc phan da hoc se duoc xu ly
        // bang nghiep vu hoc lai hoac cai thien

        if (latestRecords.has(subjectId)) {
            continue;
        }

        const prerequisites = new Map();

        // Dieu kien tien quyet trong CurriculumSubject

        for (const prerequisite of
            item.prerequisites || []) {

            if (!prerequisite) continue;

            const id = String(
                prerequisite._id || prerequisite
            );

            prerequisites.set(id, {

                subjectId: id,

                subjectCode:
                    prerequisite.subjectCode || null,

                subjectName:
                    prerequisite.subjectName || null

            });

        }

        // Dieu kien tien quyet theo phien ban CTDT

        const subjectRules = rules.filter(
            rule =>
                String(rule.subject) === subjectId
        );

        for (const rule of subjectRules) {

            if (
                rule.type !== "prerequisite" ||
                !rule.prerequisiteSubject
            ) {
                continue;
            }

            const prerequisite =
                rule.prerequisiteSubject;

            const id = String(
                prerequisite._id || prerequisite
            );

            prerequisites.set(id, {

                subjectId: id,

                subjectCode:
                    prerequisite.subjectCode || null,

                subjectName:
                    prerequisite.subjectName || null

            });

        }

        const missingPrerequisites =

            [...prerequisites.values()]

                .filter(
                    prerequisite =>
                        !passedSubjectIds.has(
                            prerequisite.subjectId
                        )
                );

        const corequisites = subjectRules

            .filter(
                rule =>
                    rule.type === "corequisite" &&
                    rule.prerequisiteSubject
            )

            .map(rule => ({

                subjectId: String(
                    rule.prerequisiteSubject._id ||
                    rule.prerequisiteSubject
                ),

                subjectCode:
                    rule.prerequisiteSubject
                        .subjectCode || null,

                subjectName:
                    rule.prerequisiteSubject
                        .subjectName || null

            }));

        courses.push({

            curriculumSubjectId: item._id,

            subjectId,

            subjectCode:
                item.subject.subjectCode,

            subjectName:
                item.subject.subjectName,

            credits: item.credits,

            group: item.group,

            recommendedSemester:
                item.recommendedSemester,

            registrationType: "elective",

            isRequired: false,

            prerequisites:
                [...prerequisites.values()],

            missingPrerequisites,

            corequisites,

            meetsPrerequisites:
                missingPrerequisites.length === 0,

            eligibilityStatus:
                missingPrerequisites.length === 0

                    ? "requires_review"

                    : "missing_prerequisites"

        });

    }

    courses.sort((a, b) => {

        if (
            a.meetsPrerequisites !==
            b.meetsPrerequisites
        ) {
            return a.meetsPrerequisites ? -1 : 1;
        }

        return (
            (a.recommendedSemester ?? 999) -
            (b.recommendedSemester ?? 999)
        );

    });

    return {

        studentId: student._id,

        studentCode: student.studentCode,

        curriculum: student.curriculum,

        curriculumVersion:
            student.curriculumVersion || null,

        summary: {

            total: courses.length,

            meetsPrerequisites: courses.filter(
                item => item.meetsPrerequisites
            ).length,

            missingPrerequisites: courses.filter(
                item => !item.meetsPrerequisites
            ).length

        },

        courses,

        note:
            "Danh sách học phần tự chọn theo phiên bản " +
            "chương trình đào tạo. Cần cố vấn kiểm tra " +
            "điều kiện song hành, nhóm tín chỉ và " +
            "quy chế trước khi phê duyệt."

    };

};

module.exports = {
    getCurriculumFilter,
    getElectiveCandidates
};
