import { app } from "./app.js";
import { connectDatabase } from "./config/db.js";
import { env } from "./config/env.js";

if (!env.useLocalData) await connectDatabase();
else console.log("Using local job data; MongoDB connection skipped");
app.listen(env.port, () => console.log(`CareerOS backend listening on port ${env.port}`));
