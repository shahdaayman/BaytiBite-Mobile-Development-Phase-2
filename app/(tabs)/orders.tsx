import { router,useFocusEffect } from 'expo-router';
import {useCallback} from 'react';
import {ActivityIndicator,Pressable,ScrollView,Text,View} from 'react-native';
import { Badge, Header, LoadMore, MealImage, Screen } from '../../src/components/ui';
import {ErrorMessage} from '../../src/components/ErrorMessage';
import { useOrderHistoryViewModel } from '../../src/viewmodels/useOrderHistoryViewModel';

export default function Orders() {
  const vm = useOrderHistoryViewModel();
  useFocusEffect(useCallback(()=>{void vm.refreshReviewEligibility()},[vm.filter]));

  return (
    <Screen>
      <Header title="My Orders" />
      {!vm.hydrated?<View className="items-center py-20"><ActivityIndicator size="large" color="#EF6C00"/><Text className="mt-3 text-[#6E675E]">Loading your orders...</Text></View>:null}
      {vm.hydrated?(
      <View className="px-5">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mb-5"
          contentContainerClassName="pr-5"
        >
          {vm.filters.map((x) => (
            <Pressable key={x} onPress={() => vm.setFilter(x)}>
              <Badge active={vm.filter === x}>{x}</Badge>
            </Pressable>
          ))}
        </ScrollView>

        {vm.orders.map((order) => {
          const meal = vm.mealFor(order.items[0]?.mealId);
          const isComplete = vm.isComplete(order.status);

          return (
            <View
              key={order.id}
              className="mb-3 flex-row flex-wrap items-center rounded-2xl bg-white p-3"
            >
              {meal && (
                <MealImage uri={meal.image} className="h-20 w-20 rounded-xl" />
              )}
              <View className="ml-3 flex-1">
                <Text className="font-bold">
                  {meal?.name ?? 'BaytiBite order'}
                </Text>
                <Text className="text-xs text-[#6E675E]">
                  Order #{order.id} · EGP {order.total}
                </Text>
                <Text
                  className={`mt-1 text-xs font-semibold ${
                    order.status === 'Cancelled'
                      ? 'text-red-500'
                      : order.status === 'Delivered'
                        ? 'text-leaf'
                        : 'text-orange'
                  }`}
                >
                  {order.status}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  if (isComplete) {
                    vm.reorder(order.id);
                    router.push('/cart');
                  } else {
                    router.push(`/tracking/${order.id}`);
                  }
                }}
                className="rounded-xl border border-orange px-3 py-2"
              >
                <Text className="text-xs font-bold text-orange">
                  {isComplete ? 'Reorder' : 'Track'}
                </Text>
              </Pressable>
              {order.status==='Delivered'?<View className="mt-2 w-full border-t border-[#F0E5D4] pt-2">{order.items.map(item=>{const eligible=vm.reviewFor(order.id,item.mealId),itemMeal=vm.mealFor(item.mealId);if(!eligible)return null;return <Pressable key={item.mealId} onPress={()=>router.push({pathname:'/review',params:{orderId:order.id,mealId:item.mealId,reviewId:eligible.review?.id??'',rating:String(eligible.review?.rating??''),comment:eligible.review?.comment??''}})} className="mb-1 flex-row items-center justify-between py-1"><Text numberOfLines={1} className="mr-2 flex-1 text-xs text-[#6E675E]">{itemMeal?.name??'Ordered meal'}</Text><Text className="text-xs font-bold text-orange">{eligible.review?'Edit review':'Write a review'}</Text></Pressable>})}</View>:null}
            </View>
          );
        })}

        {vm.error?<View className="mb-4"><ErrorMessage error={vm.error}/><Pressable accessibilityRole="button" onPress={()=>void vm.refresh()} className="self-start rounded-xl bg-white px-4 py-2"><Text className="font-bold text-orange">Try again</Text></Pressable></View>:null}
        {!vm.error && !vm.orders.length && (
          <Text className="py-16 text-center text-[#6E675E]">
            No orders in this section yet.
          </Text>
        )}
        <LoadMore hasMore={vm.hasMore} loading={vm.loadingMore} error={vm.loadMoreError} onPress={()=>void vm.loadMore()} />
      </View>
      ):null}
    </Screen>
  );
}
