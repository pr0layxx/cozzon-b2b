import { defineConfig,loadEnv } from "vite";
export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),"");
 const target=env.COZZON_API_TARGET || "http://127.0.0.1:3000";
 return {server:{fs:{allow:[".","../cozzon-theme"]},host:"127.0.0.1",port:5174,strictPort:true,proxy:{"/api/v1":{target,changeOrigin:false},"/health":{target,changeOrigin:false}}},preview:{host:"127.0.0.1",port:5174,strictPort:true,proxy:{"/api/v1":{target,changeOrigin:false},"/health":{target,changeOrigin:false}}}};
});
