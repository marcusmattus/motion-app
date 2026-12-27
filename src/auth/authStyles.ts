// src/auth/authStyles.ts
import { StyleSheet } from 'react-native';
import { colors, spacing, radius, typography } from '../lib/theme';

export const authStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, padding: spacing.xl, paddingTop: spacing.xxl * 2, justifyContent: 'center' },
  logoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xl },
  logoBadge: {
    width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md,
  },
  wordmark: { fontFamily: typography.headline, fontWeight: '800', fontSize: 22, letterSpacing: 4, color: colors.textPrimary },
  title: { fontFamily: typography.headline, fontWeight: '800', fontSize: 30, color: colors.textPrimary, marginBottom: spacing.xs },
  subtitle: { fontSize: 15, color: colors.textSecondary, marginBottom: spacing.xl },
  label: { fontSize: 12, color: colors.textMuted, marginBottom: spacing.xs, letterSpacing: 1, textTransform: 'uppercase' },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.textPrimary,
    fontSize: 16,
    marginBottom: spacing.lg,
  },
  inputError: { borderColor: colors.danger },
  error: { color: colors.danger, fontSize: 13, marginBottom: spacing.md, marginTop: -spacing.sm },
  primaryBtn: { borderRadius: radius.md, overflow: 'hidden', marginTop: spacing.sm },
  primaryBtnInner: { paddingVertical: spacing.lg, alignItems: 'center' },
  primaryBtnText: { color: '#06240F', fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: spacing.xl },
  divider: { flex: 1, height: 1, backgroundColor: colors.surface },
  dividerText: { color: colors.textMuted, marginHorizontal: spacing.md, fontSize: 12 },
  oauthBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.surface,
    borderRadius: radius.md, paddingVertical: spacing.md, marginBottom: spacing.md, gap: spacing.sm,
  },
  oauthText: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xl },
  footerText: { color: colors.textSecondary, fontSize: 14 },
  footerLink: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  guestBtn: { alignItems: 'center', marginTop: spacing.xl },
  guestText: { color: colors.textMuted, fontSize: 14, textDecorationLine: 'underline' },
});
