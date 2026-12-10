
const mongoose = require("mongoose");

const User = require("./user.model");

const Faculty = require(
    "../curriculums/faculty.model"
);

const Major = require(
    "../curriculums/major.model"
);

const AdministrativeClass = require(
    "../administrative-class/administrative-class.model"
);

const StudentProfile = require(
    "../students/student-profile.model"
);

// =====================================================
// HAM HO TRO
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id, fieldName = "ID") => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError(`${fieldName} không hợp lệ`);
    }
};

const normalizeCode = value =>
    String(value || "").trim().toUpperCase();

// =====================================================
// 1. LAY DANH SACH CO VAN HOC TAP
// =====================================================

const getAdvisors = async (query = {}) => {
    const filter = {
        role: "advisor"
    };

    // Lọc theo khoa
    if (query.faculty) {
        validateId(query.faculty, "Faculty ID");

        filter.faculty = query.faculty;
    }

    // Lọc theo trạng thái tài khoản
    if (query.status) {
        if (
            !["active", "inactive", "locked"]
                .includes(query.status)
        ) {
            throw createError(
                "Trạng thái tài khoản không hợp lệ"
            );
        }

        filter.status = query.status;
    }

    const advisors = await User.find(filter)
        .select(
            "_id email role faculty status isVerified staffVerified createdAt"
        )
        .populate(
            "faculty",
            "facultyCode name status"
        )
        .sort({ email: 1 })
        .lean();

    const advisorIds = advisors.map(
        item => item._id
    );

    const classCounts =
        await AdministrativeClass.aggregate([
            {
                $match: {
                    homeroomTeacher: {
                        $in: advisorIds
                    },
                    status: "active"
                }
            },
            {
                $group: {
                    _id: "$homeroomTeacher",
                    total: { $sum: 1 }
                }
            }
        ]);

    const countMap = new Map(
        classCounts.map(item => [
            String(item._id),
            item.total
        ])
    );

    return advisors.map(advisor => ({
        ...advisor,

        hasFaculty: Boolean(advisor.faculty),

        assignedClassCount:
            countMap.get(String(advisor._id)) || 0
    }));
};

// =====================================================
// 2. PHAN CONG KHOA CHO CO VAN
// =====================================================

const assignFaculty = async (
    advisorId,
    facultyId
) => {
    validateId(advisorId, "Advisor ID");
    validateId(facultyId, "Faculty ID");

    const advisor = await User.findOne({
        _id: advisorId,
        role: "advisor"
    });

    if (!advisor) {
        throw createError(
            "Không tìm thấy cố vấn học tập",
            404
        );
    }

    if (
        advisor.status !== "active" ||
        (advisor.isVerified !== true && advisor.staffVerified !== true)
    ) {
        throw createError(
            "Tài khoản cố vấn chưa đủ điều kiện hoạt động",
            422
        );
    }

    const faculty = await Faculty.findOne({
        _id: facultyId,
        status: "active"
    });

    if (!faculty) {
        throw createError(
            "Khoa không tồn tại hoặc đã ngừng hoạt động",
            404
        );
    }

    // Kiểm tra các lớp cố vấn đang phụ trách

    const assignedClasses =
        await AdministrativeClass.find({
            homeroomTeacher: advisorId,
            status: "active"
        })
            .select("major classCode className cohort")
            .populate("major", "faculty")
            .lean();

    const conflictingClasses =
        assignedClasses.filter(item =>
            !item.major?.faculty ||
            String(item.major.faculty) !==
                String(facultyId)
        );

    // Không cho chuyển khoa khi còn phụ trách
    // các lớp thuộc khoa khác

    if (conflictingClasses.length > 0) {
        throw createError(
            "Cố vấn còn phụ trách lớp thuộc khoa khác: " +
            conflictingClasses
                .map(item => item.classCode)
                .join(", ") +
            ". Vui lòng xử lý phân công lớp trước.",
            409
        );
    }

    advisor.faculty = facultyId;

    await advisor.save();

    return User.findById(advisorId)
        .select(
            "_id email role faculty status isVerified staffVerified"
        )
        .populate(
            "faculty",
            "facultyCode name status"
        )
        .lean();
};

// =====================================================
// 3. KIEM TRA TAI KHOAN CO VAN
// =====================================================

const getActiveAdvisor = async advisorId => {
    validateId(advisorId, "Advisor ID");

    const advisor = await User.findOne({
        _id: advisorId,
        role: "advisor",
        status: "active",
        $or: [{ isVerified: true }, { staffVerified: true }]
    })
        .select("_id email role faculty")
        .lean();

    if (!advisor) {
        throw createError(
            "Tài khoản cố vấn không hợp lệ",
            403
        );
    }

    if (!advisor.faculty) {
        throw createError(
            "Cố vấn chưa được phân công khoa",
            403
        );
    }

    const faculty = await Faculty.findOne({
        _id: advisor.faculty,
        status: "active"
    })
        .select("_id facultyCode name")
        .lean();

    if (!faculty) {
        throw createError(
            "Khoa của cố vấn không còn hoạt động",
            403
        );
    }

    return {
        advisor,
        faculty
    };
};

// =====================================================
// 4. LAY DANH SACH LOP CO VAN PHU TRACH
// =====================================================

const getMyClasses = async advisorId => {
    const { advisor, faculty } =
        await getActiveAdvisor(advisorId);

    const majors = await Major.find({
        faculty: faculty._id,
        status: "active"
    })
        .select("_id majorCode name faculty")
        .lean();

    const majorIds = majors.map(
        item => item._id
    );

    const classes =
        await AdministrativeClass.find({
            homeroomTeacher: advisor._id,

            major: {
                $in: majorIds
            },

            status: "active"
        })
            .populate(
                "major",
                "majorCode name faculty"
            )
            .sort({
                cohort: -1,
                classCode: 1
            })
            .lean();

    return classes;
};

// =====================================================
// 5. LAY DANH SACH SINH VIEN PHU TRACH
// =====================================================

const getMyStudents = async (
    advisorId,
    query = {}
) => {
    const { faculty } =
        await getActiveAdvisor(advisorId);

    const classes =
        await getMyClasses(advisorId);

    let selectedClasses = classes;

    // Lọc theo lớp
    if (query.classId) {
        validateId(query.classId, "Class ID");

        const selectedClass = classes.find(
            item =>
                String(item._id) ===
                String(query.classId)
        );

        if (!selectedClass) {
            throw createError(
                "Lớp không thuộc phạm vi phụ trách",
                403
            );
        }

        selectedClasses = [selectedClass];
    }

    // Lọc theo khóa tuyển sinh
    if (query.cohort) {
        selectedClasses =
            selectedClasses.filter(item =>
                normalizeCode(item.cohort) ===
                normalizeCode(query.cohort)
            );
    }

    if (selectedClasses.length === 0) {
        return [];
    }

    const classIds = selectedClasses.map(
        item => item._id
    );

    const filter = {
        administrativeClass: {
            $in: classIds
        }
    };

    // Lọc theo trạng thái học tập
    if (query.academicStatus) {
        const allowedStatuses = [
            "studying",
            "reserved",
            "graduated",
            "suspended",
            "withdrawn"
        ];

        if (
            !allowedStatuses.includes(
                query.academicStatus
            )
        ) {
            throw createError(
                "Trạng thái học tập không hợp lệ"
            );
        }

        filter.academicStatus =
            query.academicStatus;
    }

    const students =
        await StudentProfile.find(filter)
            .select(
                "studentCode fullName gender avatar " +
                "faculty major cohort admissionYear " +
                "academicStatus administrativeClass"
            )
            .sort({ studentCode: 1 })
            .lean();

    const classMap = new Map(
        selectedClasses.map(item => [
            String(item._id),
            item
        ])
    );

    // Kiểm tra đồng thời khoa, ngành, khóa và lớp
    // Không truy vấn lại MongoDB cho từng sinh viên

    return students
        .filter(student => {
            const assignedClass = classMap.get(
                String(student.administrativeClass)
            );

            if (!assignedClass?.major) {
                return false;
            }

            const facultyCode =
                normalizeCode(student.faculty?.code);

            const majorCode =
                normalizeCode(student.major?.code);

            const cohort =
                normalizeCode(student.cohort);

            if (!facultyCode || !majorCode || !cohort) {
                return false;
            }

            return (
                facultyCode ===
                    normalizeCode(faculty.facultyCode) &&

                majorCode ===
                    normalizeCode(
                        assignedClass.major.majorCode
                    ) &&

                cohort ===
                    normalizeCode(assignedClass.cohort)
            );
        })
        .map(student => {
            const assignedClass = classMap.get(
                String(student.administrativeClass)
            );

            return {
                ...student,

                classCode: assignedClass.classCode,

                className: assignedClass.className
            };
        });
};

// =====================================================
// 6. THONG KE KHOA DA CO CO VAN
// =====================================================

const getFacultyCoverage = async () => {
    const faculties = await Faculty.find({
        status: "active"
    })
        .select("_id facultyCode name status")
        .sort({ facultyCode: 1 })
        .lean();

    const counts = await User.aggregate([
        {
            $match: {
                role: "advisor",

                status: "active",

                $or: [{ isVerified: true }, { staffVerified: true }],

                faculty: {
                    $type: "objectId"
                }
            }
        },
        {
            $group: {
                _id: "$faculty",

                advisorCount: {
                    $sum: 1
                }
            }
        }
    ]);

    const countMap = new Map(
        counts.map(item => [
            String(item._id),
            item.advisorCount
        ])
    );

    const result = faculties.map(faculty => {
        const advisorCount =
            countMap.get(String(faculty._id)) || 0;

        return {
            ...faculty,

            advisorCount,

            hasAdvisor: advisorCount > 0
        };
    });

    return {
        totalFaculties: result.length,

        assignedFaculties: result.filter(
            item => item.hasAdvisor
        ).length,

        unassignedFaculties: result.filter(
            item => !item.hasAdvisor
        ).length,

        faculties: result
    };
};

// =====================================================
// 7. THONG TIN CO VAN HIEN TAI
// =====================================================

const getMyProfile = async advisorId => {
    const { advisor, faculty } =
        await getActiveAdvisor(advisorId);

    const [classes, students] =
        await Promise.all([
            getMyClasses(advisorId),
            getMyStudents(advisorId)
        ]);

    return {
        _id: advisor._id,

        email: advisor.email,

        role: advisor.role,

        faculty,

        summary: {
            totalClasses: classes.length,

            totalStudents: students.length,

            studyingStudents: students.filter(
                item =>
                    item.academicStatus === "studying"
            ).length,

            graduatedStudents: students.filter(
                item =>
                    item.academicStatus === "graduated"
            ).length,

            totalCohorts: new Set(
                classes.map(item => item.cohort)
            ).size
        }
    };
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
    getAdvisors,
    assignFaculty,
    getMyClasses,
    getMyStudents,
    getFacultyCoverage,
    getMyProfile
};
