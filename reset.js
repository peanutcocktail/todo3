module.exports = {
  run: [
    {
      method: "shell.run",
      params: {
        path: "app",
        message: [
          "node -e \"const fs=require('fs');const path=require('path');const p=(...s)=>path.join(process.cwd(),...s);fs.rmSync(p('node_modules'),{recursive:true,force:true});fs.rmSync(p('package-lock.json'),{force:true});fs.rmSync(p('data','todos.json'),{force:true});console.log('Reset complete');\""
        ]
      }
    }
  ]
}
