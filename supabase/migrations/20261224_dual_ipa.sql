-- 音标小船 V7.3：为 words 表增加美式和英式 IPA 字段
-- 在 Supabase Dashboard -> SQL Editor 中执行一次。
ALTER TABLE public.words
  ADD COLUMN IF NOT EXISTS ipa_us text,
  ADD COLUMN IF NOT EXISTS ipa_uk text;

-- 将旧版单一 ipa 字段迁移到美式字段，保留原始数据。
UPDATE public.words
SET ipa_us = ipa
WHERE ipa_us IS NULL AND ipa IS NOT NULL;

-- 旧版页面继续读取 ipa；后续保存时也会同步更新 ipa。
