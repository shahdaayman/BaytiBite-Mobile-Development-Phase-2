import { Ionicons } from '@expo/vector-icons';
import { router,useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Button, Field, Screen } from '../src/components/ui';
import {ErrorMessage} from '../src/components/ErrorMessage';
import { useLoginViewModel } from '../src/viewmodels/useAuthViewModel';

export default function Login() {
  const vm = useLoginViewModel();
  const {verified,reset,passwordChanged}=useLocalSearchParams<{verified?:string;reset?:string;passwordChanged?:string}>();
  return (
    <Screen>
      <View className="min-h-[760px] justify-center px-7">
        <View className="mb-10 items-center">
          <View className="mb-3 h-24 w-24 items-center justify-center rounded-[32px] bg-peach">
            <Ionicons name="home" size={55} color="#176B3A" />
            <Ionicons
              name="restaurant"
              size={24}
              color="#EF6C00"
              style={{ position: 'absolute' }}
            />
          </View>
          <Text className="text-4xl font-black text-leaf">
            Bayti<Text className="text-orange">Bite</Text>
          </Text>
          <Text className="mt-2 font-semibold text-ink">
            Homemade meals, closer to you
          </Text>
        </View>
        {verified==='1'?<View accessible accessibilityRole="alert" className="mb-4 flex-row rounded-2xl bg-[#E5F4EA] p-3"><Ionicons name="checkmark-circle" size={20} color="#176B3A"/><View className="ml-2 flex-1"><Text className="font-bold text-leaf">Email verified</Text><Text className="mt-0.5 text-sm text-leaf">Your account is ready. Log in to continue.</Text></View></View>:null}
        {reset==='1'?<View accessible accessibilityRole="alert" className="mb-4 flex-row rounded-2xl bg-[#E5F4EA] p-3"><Ionicons name="checkmark-circle" size={20} color="#176B3A"/><View className="ml-2 flex-1"><Text className="font-bold text-leaf">Password updated</Text><Text className="mt-0.5 text-sm text-leaf">Log in with your new password.</Text></View></View>:null}
        {passwordChanged==='1'?<View accessible accessibilityRole="alert" className="mb-4 flex-row rounded-2xl bg-[#E5F4EA] p-3"><Ionicons name="checkmark-circle" size={20} color="#176B3A"/><View className="ml-2 flex-1"><Text className="font-bold text-leaf">Password changed</Text><Text className="mt-0.5 text-sm text-leaf">All previous sessions were signed out. Log in again.</Text></View></View>:null}
        <Field
          icon="mail-outline"
          placeholder="Email"
          value={vm.email}
          onChangeText={vm.setEmail}
          error={vm.fieldErrors.email}
        />
        <Field
          icon="lock-closed-outline"
          placeholder="Password"
          value={vm.password}
          onChangeText={vm.setPassword}
          secureTextEntry={!vm.showPassword}
          onToggleSecureText={vm.togglePasswordVisibility}
          error={vm.fieldErrors.password}
        />
        <Pressable onPress={()=>router.push('/forgot-password')} className="mb-5 items-end">
          <Text className="text-xs font-semibold text-orange">
            Forgot password?
          </Text>
        </Pressable>
        {vm.error ? <ErrorMessage error={vm.error}/> : null}
        <Button title={vm.busy ? "Logging in..." : "Log In"} disabled={vm.busy} onPress={async () => {const result=await vm.login();if(result==='verification')router.push({pathname:'/verify-email',params:{email:vm.email.trim()}})}} />
        <View className="mt-8 flex-row justify-center">
          <Text className="text-sm text-[#6E675E]">
            Don't have an account?{' '}
          </Text>
          <Pressable onPress={() => router.push('/signup')}>
            <Text className="text-sm font-bold text-orange">Sign Up</Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}
