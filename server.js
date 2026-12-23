import { createApp } from "./api.js";
import { generatedAdminPassword } from "./admin.js";

const port = process.env.PORT || 3000;
createApp().listen(port, () => {
  console.log(`ASTROVERSE at http://localhost:${port}`);
  console.log(`Admin page:  http://localhost:${port}/admin   (user name: admin)`);
  if (generatedAdminPassword)
    console.log(`No ADMIN_PASSWORD set, so this run uses a temporary one: ${generatedAdminPassword}`);
});
