<script setup lang="ts">
import { profileLabel } from './profile-api.ts';
import type { Profile } from './types.ts';
defineProps<{ profile: Profile }>();
</script>
<template>
  <article><h2>{{ profileLabel(profile) }}</h2></article>
</template>
