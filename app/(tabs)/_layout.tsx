import { Tabs } from 'expo-router';
import { View, useWindowDimensions, Platform, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

// Native iOS Fintech Tab Bar Icon with clean active indicator
function TabBarIcon({ name, color, focused }: { name: any; color: any; focused: boolean }) {
  return (
    <View className={`items-center justify-center ${focused ? 'opacity-100' : 'opacity-70'}`}>
      <Ionicons name={name} size={22} color={color} />
    </View>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768 && Platform.OS === 'web';
  const bottomInset = insets.bottom > 0 ? insets.bottom : (Platform.OS === 'web' ? 12 : 8);
  const tabHeight = 52 + bottomInset;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: isDesktop ? { display: 'none' } : {
          backgroundColor: '#FFFFFF',
          borderTopWidth: 1,
          borderTopColor: '#EBE7DF',
          elevation: 8,
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          height: tabHeight,
          paddingTop: 6,
          paddingBottom: bottomInset,
          overflow: 'visible',
        },
        tabBarItemStyle: {
          paddingVertical: 2,
          justifyContent: 'center',
          alignItems: 'center',
        },
        tabBarActiveTintColor: '#0F172A',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarShowLabel: true,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
          marginTop: 2,
          padding: 0,
        }
      }}
    >
      {/* 1. Home */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => <TabBarIcon name={focused ? 'home' : 'home-outline'} color={color} focused={focused} />,
        }}
      />

      {/* 2. Transactions */}
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Transactions',
          tabBarIcon: ({ color, focused }) => <TabBarIcon name={focused ? 'receipt' : 'receipt-outline'} color={color} focused={focused} />,
        }}
      />

      {/* 3. CENTER: Add Expense (+) Fintech Elevated Button */}
      <Tabs.Screen
        name="add"
        options={{
          title: 'Add Expense',
          tabBarIcon: ({ color, focused }) => (
            <View className="bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 h-12 w-12 rounded-full items-center justify-center -mt-4 shadow-md border-2 border-white transition-all">
              <Ionicons name="add" size={26} color="white" />
            </View>
          ),
          tabBarLabel: () => null,
          tabBarButton: (props) => {
            const { ref, ...rest } = props as any;
            return (
              <Pressable
                {...rest}
                hitSlop={{ top: 24, bottom: 24, left: 16, right: 16 }}
                style={[
                  props.style,
                  {
                    justifyContent: 'center',
                    alignItems: 'center',
                  },
                ]}
              >
                {props.children}
              </Pressable>
            );
          },
        }}
      />

      {/* 4. Tabular */}
      <Tabs.Screen
        name="tabular"
        options={{
          title: 'Tabular',
          tabBarIcon: ({ color, focused }) => <TabBarIcon name={focused ? 'reader' : 'reader-outline'} color={color} focused={focused} />,
        }}
      />

      {/* 5. Wallet */}
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Wallet',
          tabBarIcon: ({ color, focused }) => <TabBarIcon name={focused ? 'card' : 'card-outline'} color={color} focused={focused} />,
        }}
      />
    </Tabs>
  );
}
