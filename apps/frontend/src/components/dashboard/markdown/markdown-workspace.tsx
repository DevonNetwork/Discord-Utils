'use client';

import { useState } from 'react';
import { useT } from 'next-i18next/client';
import { MarkdownDemo, MARKDOWN_SAMPLE } from '@/components/landing/builders/markdown-demo';
import { SegmentedControl } from '@/components/dashboard/commands/form-controls';
import { AnsiComposer } from './ansi-composer';

type MarkdownMode = 'basic' | 'advanced';

export function MarkdownWorkspace() {
  const { t } = useT('builders');
  const [mode, setMode] = useState<MarkdownMode>('basic');
  const [source, setSource] = useState(MARKDOWN_SAMPLE);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          label={t('markdownMode.aria')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'basic', label: t('markdownMode.basic') },
            { value: 'advanced', label: t('markdownMode.advanced') },
          ]}
        />
        <p className="text-[12.5px] text-[#80848e]">
          {mode === 'basic' ? t('markdownMode.basicHint') : t('markdownMode.advancedHint')}
        </p>
      </div>

      {mode === 'advanced' ? (
        <AnsiComposer
          onInsert={(block) =>
            setSource((current) =>
              current.trim() ? `${current.replace(/\n+$/, '')}\n${block}` : block,
            )
          }
        />
      ) : null}

      <MarkdownDemo source={source} onSourceChange={setSource} />
    </div>
  );
}
