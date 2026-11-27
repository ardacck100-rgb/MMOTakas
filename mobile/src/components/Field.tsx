import { forwardRef } from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { HelperText, TextInput, type TextInputProps } from 'react-native-paper';
import { colors } from '@/theme';

/** Temalı metin alanı */
export const Field = forwardRef<RNTextInput, Omit<TextInputProps, 'error'> & { error?: string | false; hint?: string }>(function Field({ error, hint, style, ...props }, ref) {
  return (
    <>
      <TextInput
        ref={ref}
        mode="outlined"
        outlineStyle={{ borderRadius: 14 }}
        style={[{ backgroundColor: 'rgba(0,0,0,0.25)' }, style]}
        outlineColor={colors.glassBorder}
        activeOutlineColor={colors.primaryLight}
        textColor={colors.text}
        error={!!error}
        {...props}
      />
      {(error || hint) && (
        <HelperText type={error ? 'error' : 'info'} visible padding="none">
          {error || hint}
        </HelperText>
      )}
    </>
  );
});
