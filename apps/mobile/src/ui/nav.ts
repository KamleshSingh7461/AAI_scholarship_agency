import { colors, fonts } from './theme';

/** Header look shared by the stack and the tabs: paper background, no shadow, Archivo bold title. */
export const headerStyle = {
  headerStyle: { backgroundColor: colors.paper },
  headerShadowVisible: false,
  headerTintColor: colors.ink,
  headerTitleStyle: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
};
