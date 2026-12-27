import {defineConfig} from "@playwright/test";
export default defineConfig({
 testDir:"tests",
 workers:1,
 timeout:120000,
 use:{
 baseURL:"http://127.0.0.1:5174",
 launchOptions:{executablePath:process.env.CHROME_PATH||undefined}
 },
 webServer:{
 command:"npm run preview",
 url:"http://127.0.0.1:5174",
 reuseExistingServer:false,
 timeout:30000
 }
});
