import * as argon2 from "argon2";

const demoPassword = "marketspace123";

const emails = [
  "mostafa@marketspace.test",
  "nora@marketspace.test",
  "lina@marketspace.test",
  "idris@marketspace.test",
  "amina@marketspace.test",
  "jules@marketspace.test",
  "sana@marketspace.test",
  "owen@marketspace.test",
];

for (const email of emails) {
  const passwordHash = await argon2.hash(demoPassword);
  console.log(`${email}: ${passwordHash}`);
}
