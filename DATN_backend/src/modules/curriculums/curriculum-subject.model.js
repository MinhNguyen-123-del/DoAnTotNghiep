
const mongoose = require("mongoose");

// Môn học thuộc một chương trình đào tạo hoặc phiên bản CTĐT
const curriculumSubjectSchema = new mongoose.Schema(
  {
    curriculum: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Curriculum",
      required: true,
    },

    curriculumVersion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CurriculumVersion",
      default: null,
    },

    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },

    // Danh sách môn học tiên quyết
    prerequisites: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Subject",
      },
    ],

    requirementType: {
      type: String,
      enum: [
        "normal",
        "internship",
        "graduation_project",
      ],
      default: "normal",
    },

    isRequired: {
      type: Boolean,
      default: true,
    },

    recommendedSemester: {
      type: Number,
      min: 1,
      default: null,
    },

    group: {
      type: String,
      trim: true,
      default: "general",
    },

    credits: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Giữ nguyên các index hiện tại
curriculumSubjectSchema.index(
  { curriculum: 1, subject: 1 },
  {
    unique: true,
    partialFilterExpression: {
      curriculumVersion: null,
    },
  }
);

curriculumSubjectSchema.index(
  { curriculumVersion: 1, subject: 1 },
  {
    unique: true,
    partialFilterExpression: {
      curriculumVersion: { $type: "objectId" },
    },
  }
);

curriculumSubjectSchema.index({
  curriculumVersion: 1,
  isRequired: 1,
});

module.exports = mongoose.model(
  "CurriculumSubject",
  curriculumSubjectSchema
);
