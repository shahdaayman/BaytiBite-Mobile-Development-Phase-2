import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { PropsWithChildren, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageResizeMode,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const Screen = ({
  children,
  scroll = true,
}: PropsWithChildren<{ scroll?: boolean }>) => (
  <SafeAreaView edges={['top','left','right']} className="flex-1 bg-cream">
    {scroll ? (
      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-28 pt-1"
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    ) : (
      children
    )}
  </SafeAreaView>
);
export const Header = ({
  title,
  back = false,
  right,
}: {
  title: string;
  back?: boolean;
  right?: React.ReactNode;
}) => (
  <View className="min-h-16 flex-row items-center justify-between px-5 pb-4 pt-3">
    <View className="w-10">
      {back && (
        <Pressable
          onPress={() => router.back()}
          className="h-10 w-10 items-center justify-center rounded-full bg-white"
        >
          <Ionicons name="chevron-back" size={22} color="#172018" />
        </Pressable>
      )}
    </View>
    <Text numberOfLines={1} className="mx-2 flex-1 text-center text-lg font-bold leading-6 text-ink">{title}</Text>
    <View className="w-10 items-end">{right}</View>
  </View>
);
export const Button = ({
  title,
  onPress,
  secondary = false,
  disabled = false,
}: {
  title: string;
  onPress(): void;
  secondary?: boolean;
  disabled?: boolean;
}) => (
  <Pressable
    disabled={disabled}
    onPress={onPress}
    className={`h-14 items-center justify-center rounded-2xl ${disabled ? 'bg-sand' : secondary ? 'border border-orange bg-white' : 'bg-orange'}`}
  >
    <Text className={`font-bold ${secondary ? 'text-orange' : 'text-white'}`}>
      {title}
    </Text>
  </Pressable>
);
export const Field = ({
  placeholder,
  value,
  onChangeText,
  icon = 'search',
  secureTextEntry = false,
  error,
  onToggleSecureText,
  keyboardType,
  maxLength,
  autoComplete,
  autoCapitalize,
}: any) => (
  <View className="mb-3">
  <View className={`flex-row items-center rounded-2xl border bg-white px-4 ${error?'border-red-500':'border-[#E7DCCB]'}`}>
    <Ionicons name={icon} size={19} color="#766F66" />
    <TextInput
      className="h-14 flex-1 px-3 text-ink"
      placeholder={placeholder}
      placeholderTextColor="#9B948B"
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={secureTextEntry}
      accessibilityHint={error||undefined}
      keyboardType={keyboardType}
      maxLength={maxLength}
      autoComplete={autoComplete}
      autoCapitalize={autoCapitalize}
    />
    {onToggleSecureText?<Pressable accessibilityRole="button" accessibilityLabel={secureTextEntry?'Show password':'Hide password'} onPress={onToggleSecureText} className="h-10 w-10 items-center justify-center"><Ionicons name={secureTextEntry?'eye-outline':'eye-off-outline'} size={20} color="#766F66"/></Pressable>:null}
  </View>
  {error?<Text accessibilityRole="alert" className="mt-1 px-2 text-xs text-red-600">{error}</Text>:null}
  </View>
);
export const Badge = ({
  children,
  active = false,
}: PropsWithChildren<{ active?: boolean }>) => (
  <View
    className={`mr-2 rounded-full px-4 py-2.5 ${active ? 'bg-orange' : 'bg-sand'}`}
  >
    <Text
      className={`text-xs font-semibold ${active ? 'text-white' : 'text-ink'}`}
    >
      {children}
    </Text>
  </View>
);
// Remote image with a neutral placeholder when the address is missing, not HTTPS, or
// fails to load. The placeholder never stands in for business data such as a photo of
// a different meal.
export function RemoteImage({
  uri,
  className = 'h-28 w-full',
  resizeMode = 'cover',
  label = 'Image unavailable',
}: {
  uri?: string | null;
  className?: string;
  resizeMode?: ImageResizeMode;
  label?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const usable = typeof uri === 'string' && /^https:\/\/[^\s]+$/i.test(uri) && failed !== uri;
  if (!usable)
    return (
      <View
        accessibilityRole="image"
        accessibilityLabel={label}
        className={`${className} items-center justify-center bg-sand`}
      >
        <Ionicons name="image-outline" size={22} color="#9B948B" />
      </View>
    );
  return (
    <Image
      source={{ uri }}
      className={`${className} bg-sand`}
      resizeMode={resizeMode}
      onError={() => setFailed(uri)}
    />
  );
}
export const MealImage = ({
  uri,
  className = 'h-28 w-full',
}: {
  uri: string;
  className?: string;
}) => <RemoteImage uri={uri} className={className} label="Meal photo unavailable" />;

// Footer for paginated lists: offers the next page, shows progress, and keeps a retry
// available when a later page fails, without hiding records already shown.
export const LoadMore = ({
  hasMore,
  loading,
  error,
  onPress,
}: {
  hasMore: boolean;
  loading: boolean;
  error?: { title: string; message: string } | null;
  onPress: () => void;
}) => {
  if (loading)
    return (
      <View className="items-center py-4">
        <ActivityIndicator color="#EF6C00" />
      </View>
    );
  if (error)
    return (
      <View className="mb-6 rounded-2xl bg-[#FFF1EE] p-4">
        <Text className="font-bold text-[#8F1D18]">{error.title}</Text>
        <Text className="mt-1 text-sm text-[#8F1D18]">{error.message}</Text>
        <Pressable accessibilityRole="button" onPress={onPress} className="mt-3 self-start rounded-xl bg-white px-4 py-2">
          <Text className="font-bold text-orange">Try again</Text>
        </Pressable>
      </View>
    );
  if (!hasMore) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="mb-6 items-center rounded-2xl border border-[#E7DCCB] bg-white py-3"
    >
      <Text className="font-bold text-orange">Load more</Text>
    </Pressable>
  );
};
