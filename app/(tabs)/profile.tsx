import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header, Screen, Field, Button } from '../../src/components/ui';
import {ErrorMessage} from '../../src/components/ErrorMessage';
import { useProfileViewModel } from '../../src/viewmodels/useProfileViewModel';

export default function Profile() {
  const vm = useProfileViewModel();
  const rows: Array<{
    icon: ComponentProps<typeof Ionicons>['name'];
    label: string;
    route: Parameters<typeof router.push>[0];
  }> = [
    { icon: 'location-outline', label: 'My addresses', route: '/addresses' },
    { icon: 'card-outline', label: 'Payment methods', route: '/payments' },
    { icon: 'receipt-outline', label: 'My orders', route: '/(tabs)/orders' },
    { icon: 'heart-outline', label: 'Favorites', route: '/favorites' },
    { icon: 'help-circle-outline', label: 'Help & support', route: '/support' },
    { icon: 'settings-outline', label: 'Settings', route: '/settings' },
    { icon: 'key-outline', label: 'Change password', route: '/change-password' },
  ];
  return (
    <Screen>
      <Header title="My Profile" />
      <View className="items-center px-5">
        <View className="h-24 w-24 items-center justify-center rounded-full bg-peach">
          <Ionicons name="person" size={48} color="#172018" />
        </View>
        <Text className="mt-3 text-2xl font-black text-ink">{vm.userName}</Text>
        <Text className="text-sm text-[#6E675E]">{vm.email}</Text>
        <Text className="mt-1 text-sm text-[#6E675E]">{vm.phone}</Text><View className="mt-2 flex-row items-center rounded-full bg-[#E5F4EA] px-3 py-1"><Ionicons name={vm.emailVerified?'checkmark-circle':'alert-circle'} size={16} color="#176B3A"/><Text className="ml-1 text-xs font-bold text-leaf">Email {vm.emailVerified?'verified':'not verified'}</Text></View>
        <Text onPress={()=>vm.setEditing(!vm.editing)} className="mt-3 font-semibold text-orange">{vm.editing?'Cancel':'Edit profile'}</Text>{vm.editing&&<View className="mt-3 w-full">{vm.error?<ErrorMessage error={vm.error}/>:null}<Text className="mb-1 font-bold text-ink">Full name</Text><Field icon="person-outline" placeholder="Full name" value={vm.name} onChangeText={vm.setName} error={vm.fieldErrors.name}/><Text className="mb-1 font-bold text-ink">Phone number</Text><Field icon="call-outline" placeholder="Phone number" keyboardType="phone-pad" value={vm.phone} onChangeText={vm.setPhone} error={vm.fieldErrors.phone}/><Text className="mb-3 text-xs text-[#6E675E]">Email address is read-only for account security.</Text><Button title={vm.busy?'Saving...':'Save profile'} disabled={vm.busy} onPress={vm.save}/></View>}
        <View className="mt-7 w-full overflow-hidden rounded-2xl bg-white">
          {rows.map(({ icon, label, route }, index) => (
            <Pressable
              key={label}
              onPress={() => router.push(route)}
              className={`flex-row items-center p-4 ${index < rows.length - 1 ? 'border-b border-[#F0E7D9]' : ''}`}
            >
              <Ionicons name={icon} size={21} color="#172018" />
              <Text className="ml-3 flex-1 font-medium text-ink">{label}</Text>
              <Ionicons name="chevron-forward" size={18} color="#A1988C" />
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={vm.logout}
          className="mt-6 w-full rounded-2xl bg-[#FFE0D8] py-4"
        >
          <Text className="text-center font-bold text-red-600">Log out</Text>
        </Pressable>
      </View>
    </Screen>
  );
}
