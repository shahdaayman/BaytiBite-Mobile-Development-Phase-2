import {logout} from '../services/api';
import {logError} from '../utils/errors';
export const ADMIN_MORE_LINKS=[['people-outline','Customers','/(admin)/customers'],['star-outline','Reviews','/(admin)/reviews'],['card-outline','Payments','/(admin)/payments'],['time-outline','Delivery settings','/(admin)/delivery-settings'],['chatbubbles-outline','Support Management','/(admin)/support'],['help-circle-outline','FAQ Management','/(admin)/faqs'],['person-circle-outline','Admin profile','/(admin)/profile']] as const;
// Session management stays out of the screen.
export function useAdminMoreViewModel(){return {links:ADMIN_MORE_LINKS,logout:()=>{void logout().catch(cause=>logError('administrator logout',cause))}}}
