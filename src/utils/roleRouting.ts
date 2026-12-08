export type AppRole='CUSTOMER'|'ADMIN';
export function roleHome(role:AppRole){return role==='ADMIN'?'/(admin)/dashboard':'/(tabs)/home'}
export function canEnterRoleGroup(role:AppRole,group:'customer'|'admin'){return group==='admin'?role==='ADMIN':role==='CUSTOMER'}
