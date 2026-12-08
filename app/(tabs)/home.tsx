import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { MealCard } from '../../src/components/MealCard';
import { Badge,Header, Screen } from '../../src/components/ui';
import {CatalogState} from '../../src/components/CatalogState';
import { useHomeViewModel } from '../../src/viewmodels/useHomeViewModel';

export default function Home() {
  const vm=useHomeViewModel();
  const {cartCount,featuredMeal,featuredKitchen,popularMeals}=vm;
  if(vm.catalogStatus!=='success')return <Screen><Header title="Home"/><CatalogState status={vm.catalogStatus} error={vm.catalogError} retry={vm.retryCatalog}/></Screen>;
  return (
    <Screen>
      <View className="px-5 pt-4">
        <View className="mb-4 flex-row items-center justify-between">
          <Pressable onPress={()=>router.push('/addresses')}>
            <Text className="text-xs text-[#6E675E]">Delivering to</Text>
            <View className="flex-row items-center">
              <Ionicons name="location" size={16} color="#EF6C00" />
              <Text numberOfLines={1} className="ml-1 max-w-56 font-bold text-ink">{vm.locationLabel}</Text>
              <Ionicons name="chevron-down" size={15} color="#172018" />
            </View>
          </Pressable>
          <Pressable
            onPress={() => router.push('/cart')}
            className="h-11 w-11 items-center justify-center rounded-full bg-white"
          >
            <Ionicons name="bag-outline" size={22} color="#172018" />
            {cartCount > 0 && (
              <View className="absolute -right-1 -top-1 h-5 min-w-5 items-center justify-center rounded-full bg-orange">
                <Text className="text-[10px] font-bold text-white">
                  {cartCount}
                </Text>
              </View>
            )}
          </Pressable>
        </View>
        <Pressable
          onPress={() => router.push('/(tabs)/search')}
          className="mb-4 flex-row items-center rounded-2xl bg-white px-4 py-4"
        >
          <Ionicons name="search" size={20} color="#756E65" />
          <Text className="ml-3 text-[#A0988E]">
            Search meals, cuisines, or cooks...
          </Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="px-5 pb-4"
      >
        {vm.categories.map(({ icon, label }) => (
          <Pressable key={label} onPress={()=>router.push({pathname:'/(tabs)/search',params:{category:label}})}><Badge>
            <Ionicons name={icon} size={14} color="#172018" /> {label}
          </Badge></Pressable>
        ))}
      </ScrollView>
      <View className="px-5">
        {featuredMeal?<View className="mb-6 h-40 overflow-hidden rounded-3xl">
          <Image source={{uri:featuredMeal.image}} className="absolute inset-0 h-full w-full" resizeMode="cover"/>
          <View className="flex-1 justify-center bg-black/30 p-5">
            <Text className="w-44 text-2xl font-black text-white">
              Real Home Cooking. Real People.
            </Text>
            <Pressable
              onPress={() => router.push('/(tabs)/search')}
              className="mt-3 w-28 rounded-xl bg-orange py-3"
            >
              <Text className="text-center text-xs font-bold text-white">
                Explore now
              </Text>
            </Pressable>
          </View>
        </View>:null}
        <View className="mb-3 flex-row items-center justify-between">
          <Text className="text-xl font-bold text-ink">Popular meals</Text>
          <Pressable onPress={() => router.push('/(tabs)/search')}>
            <Text className="text-sm font-semibold text-orange">See all</Text>
          </Pressable>
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="px-5"
      >
        {popularMeals.map((m) => (
          <MealCard key={m.id} meal={m} />
        ))}
      </ScrollView>
      {featuredKitchen?<View className="mx-5 mt-7 rounded-3xl bg-leaf p-5">
        <Text className="text-lg font-bold text-white">
          Meet your neighborhood cooks
        </Text>
        <Text className="mt-1 text-sm text-white/80">
          Fresh meals, local stories, stronger communities.
        </Text>
        <Pressable
          onPress={() => router.push(`/kitchen/${featuredKitchen.id}`)}
          className="mt-4 self-start rounded-xl bg-white px-4 py-3"
        >
          <Text className="font-bold text-leaf">Visit {featuredKitchen.name}</Text>
        </Pressable>
      </View>:null}
    </Screen>
  );
}
