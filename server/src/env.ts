import path from "node:path";
import dotenv from "dotenv";

// npm ejecuta el servidor desde server/, pero el .env se documenta en la raíz: se aceptan los dos.
// Debe importarse antes que cualquier módulo que lea process.env.
dotenv.config({ path: [path.join(__dirname, "..", ".env"), path.join(__dirname, "..", "..", ".env")] });
