export function createSingleFlightInitializer(task:()=>Promise<void>){let pending:Promise<void>|undefined;return()=>pending??=(async()=>{await task()})()}
export async function initializeSession(restore:()=>Promise<boolean>,load:()=>Promise<void>){const restored=await restore();if(restored)await load();return restored}
