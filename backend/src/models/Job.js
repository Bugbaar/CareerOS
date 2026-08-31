import mongoose from "mongoose";

const jobSchema = new mongoose.Schema(
  {
    externalId: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, index: true },
    company: { type: String, required: true, trim: true, index: true },
    location: { type: String, required: true, trim: true, index: true },
    type: { type: String, enum: ["job", "internship"], required: true, index: true },
    tags: { type: [String], default: [] },
    url: { type: String, required: true, match: /^https?:\/\// },
    postedAt: { type: Date, default: null, index: true },
    source: { type: String, required: true, trim: true, index: true },
    description: { type: String, default: null },
    isActive: { type: Boolean, default: true, index: true },
    lastSeenAt: { type: Date, default: Date.now, index: true }
  },
  { timestamps: true, versionKey: false, collection: "jobs" }
);

jobSchema.index({ source: 1, externalId: 1 }, { unique: true });
jobSchema.index({ isActive: 1, postedAt: -1 });
jobSchema.index({ title: "text", company: "text", tags: "text" });

export const Job = mongoose.models.Job || mongoose.model("Job", jobSchema);
