import {ScrollView,Text,TextInput,View} from 'react-native';
import {AdminState} from '../../src/components/AdminState';
import {Button,Header,Screen} from '../../src/components/ui';
import {PaymentFilter,useAdminPaymentsViewModel} from '../../src/viewmodels/useAdminPaymentsViewModel';

const filters:PaymentFilter[]=['ALL','PENDING','PAID','FAILED','CANCELLED'];
export default function Payments(){
 const vm=useAdminPaymentsViewModel();
 return <Screen><Header title="Payment Management" back/><View className="px-5">
  <AdminState loading={vm.loading} error={vm.error} empty={!vm.data} retry={()=>void vm.refresh()}/>
  {vm.data?<>
   <View className="mb-4 flex-row flex-wrap justify-between">{[['Confirmed total',`EGP ${vm.data.statistics.confirmedTotal}`],['Pending total',`EGP ${vm.data.statistics.pendingTotal}`],['Pending cash',vm.data.statistics.pendingCash],['Failed',vm.data.statistics.failed]].map(([label,value])=><View key={String(label)} className="mb-3 w-[48%] rounded-2xl bg-white p-4"><Text className="text-xs text-[#6E675E]">{label}</Text><Text className="mt-1 text-xl font-black">{value}</Text></View>)}</View>
   <TextInput value={vm.query} onChangeText={vm.setQuery} placeholder="Search order or customer" className="mb-3 rounded-2xl bg-white px-4 py-3 text-ink"/>
   <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">{filters.map(filter=><Text key={filter} onPress={()=>vm.setFilter(filter)} className={`mr-2 rounded-full px-4 py-2 font-semibold ${vm.filter===filter?'bg-orange text-white':'bg-white text-[#6E675E]'}`}>{filter==='ALL'?'All':filter[0]+filter.slice(1).toLowerCase()}</Text>)}</ScrollView>
   {!vm.payments.length?<View className="rounded-2xl bg-white p-6"><Text className="text-center font-semibold text-ink">No matching payments</Text><Text className="mt-1 text-center text-sm text-[#6E675E]">Try another search or payment status.</Text></View>:vm.payments.map(p=><View key={p.id} className="mb-3 rounded-2xl bg-white p-4"><View className="flex-row justify-between"><Text className="flex-1 font-bold">Order #{p.orderId.slice(0,8)} · {p.order.user.name}</Text><Text className="ml-2 font-black text-orange">{p.currency} {p.amount}</Text></View><Text className="mt-1 text-sm font-semibold">{p.status}</Text><Text className="text-xs text-[#6E675E]">{p.method==='CASH_ON_DELIVERY'?'Cash on Delivery':'Online Card'} · {new Date(p.createdAt).toLocaleString()}</Text>{p.confirmedAt?<Text className="mt-1 text-xs text-leaf">Confirmed {new Date(p.confirmedAt).toLocaleString()}</Text>:null}{p.method==='CASH_ON_DELIVERY'&&p.status==='PENDING'?<View className="mt-3"><Button title={vm.busyId===p.id?'Confirming...':'Confirm cash collected'} disabled={vm.busyId!==null} onPress={()=>void vm.confirm(p.id)}/></View>:null}</View>)}
  </>:null}
 </View></Screen>
}
