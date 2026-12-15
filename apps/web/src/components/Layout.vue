<script>
export default { name: 'AppLayout' }
</script>

<template>
  <div class="w-full">
    <el-header class="bg-primary leading-11">
      <ul class="flex justify-between items-center h-full">
        <li class="text-white font-semibold">JSON Config Manager</li>
        <li class="list-none">
          <router-link to="/create">+ Create resource</router-link>
        </li>
      </ul>
    </el-header>
    <el-main>
      <router-view />
    </el-main>
  </div>
</template>

<style lang="scss" scoped>
.el-header {
  a {
    @apply text-white;
  }
}
</style>
