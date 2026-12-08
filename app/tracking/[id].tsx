import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import {ActivityIndicator,Linking,Pressable,Text,View} from 'react-native';
import {Button,Header,Screen} from '../../src/components/ui';
import {ErrorMessage} from '../../src/components/ErrorMessage';
import { useOrderTrackingViewModel } from '../../src/viewmodels/useOrderTrackingViewModel';

export default function Tracking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const vm = useOrderTrackingViewModel(id);
  return (
    <Screen>
      <Header title="Order Tracking" back />
      <View className="px-5">
        {vm.error?<View className="mb-4"><ErrorMessage error={vm.error}/><Button title="Retry" secondary onPress={vm.retry}/></View>:null}
        {!vm.hydrated?<View className="items-center py-16"><ActivityIndicator size="large" color="#EF6C00"/><Text className="mt-3 text-[#6E675E]">Loading order...</Text></View>:null}
        {vm.hydrated&&!vm.order?<View className="items-center py-16"><Text className="text-lg font-bold text-ink">Order unavailable</Text><Text className="mt-2 text-center text-[#6E675E]">This order could not be found in your account.</Text></View>:null}
        {vm.order?<>
        <Text className="text-sm text-[#6E675E]">Configured delivery estimate: {vm.order.estimatedMinMinutes}–{vm.order.estimatedMaxMinutes} min</Text>
        <Text className="text-3xl font-black text-ink">{vm.order.status}</Text>
        <Text className="mt-1 text-xs text-[#6E675E]">Order #{id}</Text>
        <View className="my-8 flex-row justify-between">
          {vm.steps.map((s, i) => (
            <View key={s} className="w-1/4 items-center">
              <View
                className={`h-10 w-10 items-center justify-center rounded-full ${i <= vm.currentStep ? 'bg-orange' : 'bg-sand'}`}
              >
                <Ionicons
                  name={
                    i === 0
                      ? 'checkmark'
                      : i === 1
                        ? 'restaurant'
                        : i === 2
                          ? 'bicycle'
                          : 'home'
                  }
                  size={18}
                  color={i <= vm.currentStep ? 'white' : '#847A6F'}
                />
              </View>
              <Text className="mt-2 text-center text-[11px] font-semibold">
                {s}
              </Text>
            </View>
          ))}
        </View>
        <View className="rounded-3xl bg-white p-4"><Text className="font-bold text-ink">Status history</Text>{vm.order.statusHistory?.length?vm.order.statusHistory.map((entry,index)=><View key={`${entry.createdAt}-${index}`} className="mt-3"><Text className="font-semibold text-orange">{entry.newStatus}</Text><Text className="text-xs text-[#6E675E]">{new Date(entry.createdAt).toLocaleString()}</Text></View>):<Text className="mt-2 text-sm text-[#6E675E]">Your order is confirmed. Updates will appear here.</Text>}</View>
        <View className="mt-5 flex-row items-center rounded-2xl bg-white p-4">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-peach">
            <Ionicons name="person" size={24} color="#172018" />
          </View>
          <View className="ml-3 flex-1">
            <Text className="font-bold">{vm.order.rider?.name??'Rider assignment pending'}</Text>
            <Text className="text-xs text-[#6E675E]">{vm.order.rider?'Your delivery rider':'We will show rider details once assigned.'}</Text>
          </View>
          {vm.order.rider?<Pressable accessibilityRole="button" accessibilityLabel="Call delivery rider" onPress={()=>void Linking.openURL(`tel:${vm.order!.rider!.phone}`)} className="mr-2 h-10 w-10 items-center justify-center rounded-full bg-[#EAF3EC]">
            <Ionicons name="call" size={18} color="#176B3A" />
          </Pressable>:null}
        </View>
        </>:null}
      </View>
    </Screen>
  );
}
