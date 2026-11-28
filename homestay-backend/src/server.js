
import "dotenv/config";
import app from "./app.js";
import prisma from "./config/prisma.js";

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  try {
    console.log("Starting backend...");

    await prisma.$connect();
    console.log("Prisma connected successfully.");

    const server = app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });

    server.on("close", () => {
      console.log("HTTP server closed.");
    });

    server.on("error", (error) => {
      console.error("HTTP server error:", error);
    });

  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
