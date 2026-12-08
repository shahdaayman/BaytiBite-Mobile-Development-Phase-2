import {Ionicons} from '@expo/vector-icons';
import {router} from 'expo-router';
import {Pressable,Text,View} from 'react-native';
import {AdminState} from '../../src/components/AdminState';
import {Header,Screen} from '../../src/components/ui';
import {useAdminDashboardViewModel} from '../../src/viewmodels/useAdminDashboardViewModel';

export default function Dashboard(){
 const vm=useAdminDashboardViewModel();
 const cards=vm.data?[
  ['people-outline','Customers',vm.data.totalCustomers],['receipt-outline','Total orders',vm.data.totalOrders],
  ['time-outline','Pending',vm.data.pendingOrders],['checkmark-circle-outline','Delivered',vm.data.deliveredOrders],
  ['restaurant-outline','Available meals',vm.data.availableMeals],['bicycle-outline','Available riders',vm.data.availableRiders]
 ]:[];
 return <Screen><Header title="Admin Dashboard"/><View className="px-5">
  <AdminState loading={vm.loading} error={vm.error} empty={!vm.data} emptyTitle="Dashboard unavailable" emptyMessage="Dashboard statistics will appear when available." retry={()=>void vm.refresh()}/>
  {vm.data?<>
   <View className="flex-row flex-wrap justify-between">{cards.map(([icon,label,value])=><View key={String(label)} className="mb-3 w-[48%] rounded-2xl bg-white p-4"><View className="mb-3 h-8 w-8 items-center justify-center rounded-lg bg-peach"><Ionicons name={icon as any} size={17} color="#EF6C00"/></View><Text className="text-xs text-[#6E675E]">{label}</Text><Text className="mt-1 text-2xl font-black text-ink">{value}</Text></View>)}</View>
   <View className="rounded-2xl bg-leaf p-5"><View className="flex-row items-center"><Ionicons name="trending-up-outline" size={18} color="white"/><Text className="ml-2 text-sm text-white/80">Delivered-order sales total</Text></View><Text className="text-3xl font-black text-white">EGP {vm.data.deliveredOrderSales}</Text><Text className="mt-1 text-xs text-white/70">Order value, not confirmed payment collection</Text></View>
   <View className="mt-3 flex-row gap-3"><View className="flex-1 rounded-2xl bg-white p-4"><Ionicons name="shield-checkmark-outline" size={18} color="#2E7D32"/><Text className="mt-2 text-xs text-[#6E675E]">Confirmed payments</Text><Text className="mt-1 text-lg font-black text-ink">EGP {vm.data.confirmedCollectedPayments}</Text></View><View className="flex-1 rounded-2xl bg-white p-4"><Ionicons name="hourglass-outline" size={18} color="#D97706"/><Text className="mt-2 text-xs text-[#6E675E]">Pending payments</Text><Text className="mt-1 text-lg font-black text-ink">EGP {vm.data.pendingPayments}</Text></View></View>
   <Text className="mb-3 mt-6 text-lg font-bold">Quick management</Text><View className="flex-row gap-2">{[['Orders','/(admin)/orders'],['Meals','/(admin)/meals'],['Payments','/(admin)/payments']].map(([x,path])=><Pressable key={x} onPress={()=>router.push(path as any)} className="flex-1 rounded-xl bg-peach p-3"><Text className="text-center font-bold text-orange">{x}</Text></Pressable>)}</View>
   <Text className="mb-3 mt-6 text-lg font-bold">Recent orders</Text>{!vm.data.recentOrders.length?<View className="rounded-2xl bg-white p-6"><Text className="text-center text-[#6E675E]">No recent orders yet.</Text></View>:vm.data.recentOrders.map(o=><View key={o.id} className="mb-2 rounded-xl bg-white p-3"><Text className="font-bold">#{o.id.slice(0,8)} · {o.user.name}</Text><Text className="text-xs text-[#6E675E]">{o.status} · EGP {o.total}</Text></View>)}
  </>:null}
 </View></Screen>
}
