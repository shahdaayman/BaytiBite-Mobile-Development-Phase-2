import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Button, Header, Screen } from '../src/components/ui';
import {ErrorMessage} from '../src/components/ErrorMessage';
import { useCheckoutViewModel } from '../src/viewmodels/useCheckoutViewModel';

export default function Checkout() {
  const vm = useCheckoutViewModel();
  return (
    <Screen>
      <Header title="Checkout" back />
      <View className="px-5">
        <Text className="mb-3 text-lg font-bold text-ink">
          Delivery address
        </Text>
        <View className="mb-6 flex-row items-center rounded-2xl bg-white p-4">
          <View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-peach">
            <Ionicons name="home" size={22} color="#EF6C00" />
          </View>
          <View className="flex-1">
            <Text className="font-bold">{vm.address?'Selected delivery address':'Select delivery address'}</Text>
            <Text className="text-sm text-[#6E675E]">{vm.address||'Choose or save an address to continue.'}</Text>
          </View>
          <Text onPress={() => router.push("/addresses")} className="font-semibold text-orange">{vm.address?'Change':'Choose'}</Text>
        </View>
        <Text className="mb-3 text-lg font-bold text-ink">Delivery time</Text>
        <View className="mb-6 rounded-2xl border border-orange bg-white p-4">
          <Text className="font-bold text-ink">{vm.quote?`ASAP (${vm.quote.estimatedMinMinutes}–${vm.quote.estimatedMaxMinutes} min)`:'Loading estimate...'}</Text>
          <Text className="mt-1 text-xs text-[#6E675E]">Configured estimate, not live traffic data</Text>
        </View>
        <Text className="mb-3 text-lg font-bold text-ink">Payment method</Text>
        {vm.paymentError?<ErrorMessage error={vm.paymentError}/>:null}
        {(['Cash on delivery', 'Card'] as const).map((method) => (
          <Pressable
            key={method}
            disabled={method === 'Card' && !vm.cardEnabled}
            onPress={() => vm.selectPayment(method)}
            className={`mb-3 flex-row items-center rounded-2xl border p-4 ${vm.payment === method ? 'border-orange bg-peach' : 'border-[#E7DCCB] bg-white'} ${method==='Card'&&!vm.cardEnabled?'opacity-60':''}`}
          >
            <Ionicons
              name={method === 'Card' ? 'card-outline' : 'cash-outline'}
              size={23}
              color="#EF6C00"
            />
            <View className="ml-3 flex-1"><Text className="font-semibold">{method==='Card'?'Online Card Payment':method}</Text>{method==='Card'?<Text className="mt-1 text-xs text-[#6E675E]">{vm.cardMessage}</Text>:null}</View>
            <Ionicons
              name={
                vm.payment === method ? 'radio-button-on' : 'radio-button-off'
              }
              size={22}
              color="#EF6C00"
            />
          </Pressable>
        ))}
        <View className="my-5 rounded-2xl bg-white p-4">
          <View className="flex-row justify-between">
            <Text className="font-bold">Subtotal</Text><Text>EGP {vm.quote?.subtotal??'—'}</Text>
          </View><View className="mt-2 flex-row justify-between"><Text>Delivery fee</Text><Text>EGP {vm.quote?.deliveryFee??'—'}</Text></View><View className="mt-3 flex-row justify-between border-t border-[#E7DCCB] pt-3"><Text className="font-bold">Order total</Text>
            <Text className="text-lg font-black text-orange">
              EGP {vm.quote?.total??'—'}
            </Text>
          </View>
        </View>
        {vm.error?<ErrorMessage error={vm.error}/>:null}
        <Button
          title={vm.busy ? "Placing order..." : "Confirm order"} disabled={vm.busy||vm.quoteLoading||!vm.quote}
          onPress={async () => {
            const order = await vm.placeOrder();
            if (order)
              router.replace({
                pathname: '/tracking/[id]',
                params: { id: order.id },
              });
          }}
        />
      </View>
    </Screen>
  );
}
