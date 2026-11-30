import {spawnSync} from 'node:child_process';
const run=(file,args)=>{const r=spawnSync(file,args,{stdio:'inherit',windowsHide:true});if(r.error)throw r.error;if(r.status!==0)process.exit(r.status??1);};
run(process.execPath,['node_modules/tsx/dist/cli.mjs','scripts/blender/prepare-world.ts']);
run(process.env.BLENDER_PATH??(process.platform==='win32'?'D:/blender.exe':'blender'),['--background','--factory-startup','--python-exit-code','1','--python','scripts/blender/generate_world.py',...(process.argv.includes('--render')?['--','--render']:[])]);
