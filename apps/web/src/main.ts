import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { ElButton, ElDialog, ElInput } from 'element-plus'
import App from './App.vue'
import router from './router'
import './assets/styles/index.css'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import './assets/styles/admin.css'

const app = createApp(App).use(createPinia()).use(router)
for (const component of [ElButton, ElDialog, ElInput])
  app.component(component.name!, component)
app.mount('#app')
