<script setup lang="ts">
import { onMounted } from 'vue'
import { useAppStore } from '@/stores/app'
import Layout from '@/components/Layout.vue'

const store = useAppStore()
onMounted(() => store.bootstrap())
</script>

<template>
  <Layout />
</template>
