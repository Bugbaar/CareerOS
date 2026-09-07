import express from "express";
import jobsRouter from "./routes/jobs.routes.js";
import ApiError from "./utils/ApiError.js";

export const app = express();
app.use(express.json({ limit: "32kb" }));
app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/api/jobs", jobsRouter);
app.use((error, _req, res, _next) => {
  console.error(error);
  const statusCode = error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;

  const apiError = error instanceof ApiError ? error
    : new ApiError(
      statusCode, 
      statusCode === 500 ? "Internal Server Error" : error.message
    );



  res.status(apiError.statusCode).json({
    success: false,
    message: apiError.message,
    errors: apiError.errors
  });
});
