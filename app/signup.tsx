import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Button, Field, Header, Screen } from '../src/components/ui';
import {ErrorMessage} from '../src/components/ErrorMessage';
import { useSignupViewModel } from '../src/viewmodels/useAuthViewModel';
export default function Signup() {
  const vm = useSignupViewModel();
  const strengthLevel=!vm.passwordStarted?0:vm.passwordStrength.label==='Strong'?3:vm.passwordStrength.label==='Fair'?2:1;
  return (
    <Screen>
      <Header title="Create Your Account" back />
      <View className="px-6">
        <Text className="mb-6 text-[#6E675E]">
          Join BaytiBite and enjoy homemade meals from your neighborhood.
        </Text>
        <Field icon="person-outline" placeholder="Full name" value={vm.name} onChangeText={vm.setName} error={vm.fieldErrors.name}/>
        <Field icon="mail-outline" placeholder="Email" value={vm.email} onChangeText={vm.setEmail} error={vm.fieldErrors.email}/>
        <Field icon="call-outline" placeholder="Phone number" value={vm.phone} onChangeText={vm.setPhone} error={vm.fieldErrors.phone}/>
        <Field
          icon="lock-closed-outline"
          placeholder="Password" value={vm.password} onChangeText={vm.setPassword}
          secureTextEntry={!vm.showPassword}
          onToggleSecureText={vm.togglePasswordVisibility}
          error={vm.fieldErrors.password}
        />
        <View className="-mt-1 mb-4 px-1">
          <View className="flex-row items-center">
            <View className="mr-3 flex-1 flex-row gap-1">{[1,2,3].map(level=><View key={level} className={`h-1.5 flex-1 rounded-full ${level<=strengthLevel?(vm.passwordStrength.label==='Strong'?'bg-leaf':vm.passwordStrength.label==='Fair'?'bg-orange':'bg-red-500'):'bg-sand'}`}/>)}</View>
            {vm.passwordStarted?<Text className={`w-12 text-right text-xs font-bold ${vm.passwordStrength.label==='Strong'?'text-leaf':vm.passwordStrength.label==='Fair'?'text-orange':'text-red-600'}`}>{vm.passwordStrength.label}</Text>:null}
          </View>
          {vm.passwordMessage?<Text className={`mt-1.5 text-xs ${vm.passwordStarted?'text-[#766F66]':'text-[#9B948B]'}`}>{vm.passwordMessage}</Text>:null}
        </View>
        <Field
          icon="lock-closed-outline"
          placeholder="Confirm password" value={vm.confirmation} onChangeText={vm.setConfirmation}
          secureTextEntry={!vm.showConfirmation}
          onToggleSecureText={vm.toggleConfirmationVisibility}
          error={vm.fieldErrors.confirmation}
        />
        <Pressable
          onPress={vm.toggleAgreement}
          className="mb-6 flex-row items-center"
        >
          <View
            className={`mr-3 h-5 w-5 items-center justify-center rounded ${vm.agreed ? 'bg-orange' : 'border border-[#A39A8F]'}`}
          >
            {vm.agreed && <Ionicons name="checkmark" size={15} color="white" />}
          </View>
          <Text className="text-sm text-ink">
            I agree to the Terms and Conditions
          </Text>
        </Pressable>
        {vm.fieldErrors.agreement?<Text accessibilityRole="alert" className="-mt-4 mb-4 px-1 text-xs text-red-600">{vm.fieldErrors.agreement}</Text>:null}
        {vm.error ? <ErrorMessage error={vm.error}/> : null}
        <Button
          title={vm.busy ? "Creating account..." : "Sign Up"}
          disabled={!vm.agreed || vm.busy}
          onPress={async () => { if (await vm.signup()) router.replace({pathname:'/verify-email',params:{email:vm.email.trim(),sent:'1'}}); }}
        />
      </View>
    </Screen>
  );
}
