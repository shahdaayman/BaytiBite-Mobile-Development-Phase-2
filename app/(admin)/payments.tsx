import {ScrollView,Text,TextInput,View} from 'react-native';
import {AdminState} from '../../src/components/AdminState';
import {ErrorMessage} from '../../src/components/ErrorMessage';
import {Button,Header,LoadMore,Screen} from '../../src/components/ui';
import {useAdminPaymentsViewModel} from '../../src/viewmodels/useAdminPaymentsViewModel';

export default function Payments(){
 const vm=useAdminPaymentsViewModel();
 return <Screen><Header title="Payment Management" back/><View className="px-5">
  {vm.statistics?<View className="mb-4 flex-row flex-wrap justify-between">{[['Confirmed total',`EGP ${vm.statistics.confirmedTotal}`],['Pending total',`EGP ${vm.statistics.pendingTotal}`],['Pending cash',vm.statistics.pendingCash],['Failed',vm.statistics.failed]].map(([label,value])=><View key={String(label)} className="mb-3 w-[48%] rounded-2xl bg-white p-4"><Text className="text-xs text-[#6E675E]">{label}</Text><Text className="mt-1 text-xl font-black">{value}</Text></View>)}</View>:null}
  <TextInput value={vm.query} onChangeText={vm.setQuery} placeholder="Search order or customer" className="mb-3 rounded-2xl bg-white px-4 py-3 text-ink"/>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">{vm.filters.map(filter=><Text key={filter} onPress={()=>vm.setFilter(filter)} className={`mr-2 rounded-full px-4 py-2 font-semibold ${vm.filter===filter?'bg-orange text-white':'bg-white text-[#6E675E]'}`}>{vm.filterLabel(filter)}</Text>)}</ScrollView>
  {vm.actionError?<ErrorMessage error={vm.actionError}/>:null}
  <AdminState loading={vm.loading} error={vm.error} empty={!vm.payments.length} emptyTitle="No matching payments" emptyMessage="Try another search or payment status." retry={()=>void vm.refresh()}/>
  {!vm.loading&&!vm.error?<>{vm.payments.map(p=><View key={p.id} className="mb-3 rounded-2xl bg-white p-4"><View className="flex-row justify-between"><Text className="flex-1 font-bold">Order #{p.orderId.slice(0,8)} · {p.order.user.name}</Text><Text className="ml-2 font-black text-orange">{p.currency} {p.amount}</Text></View><Text className="mt-1 text-sm font-semibold">{p.status}</Text><Text className="text-xs text-[#6E675E]">{vm.methodLabel(p)} · {new Date(p.createdAt).toLocaleString()}</Text>{p.confirmedAt?<Text className="mt-1 text-xs text-leaf">Confirmed {new Date(p.confirmedAt).toLocaleString()}</Text>:null}{vm.canConfirmCash(p)?<View className="mt-3"><Button title={vm.busyId===p.id?'Confirming...':'Confirm cash collected'} disabled={vm.busyId!==null} onPress={()=>void vm.confirm(p.id)}/></View>:null}</View>)}<LoadMore hasMore={vm.hasMore} loading={vm.loadingMore} error={vm.loadMoreError} onPress={()=>void vm.loadMore()}/></>:null}
 </View></Screen>
}
