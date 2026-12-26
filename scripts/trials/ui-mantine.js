import { createElement as h } from 'react';
import { MantineProvider, Button, TextInput, Checkbox } from '@mantine/core';
export function TrialControls({ english, dark }) {
  return h(MantineProvider, { forceColorScheme: dark ? 'dark' : 'light' },
    h(Button, null, english ? 'Save' : '保存'), h(TextInput, { label: english ? 'Name' : '名前' }),
    h(Checkbox, { label: english ? 'Enabled' : '有効' }));
}
