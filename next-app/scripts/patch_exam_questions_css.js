const fs = require('fs');

function updateFile(p) {
  if (!fs.existsSync(p)) return;
  let code = fs.readFileSync(p, 'utf8');
  const target = '<span className={`flex-1 ${option.is_correct ? \'text-green-800 font-medium\' : \'text-slate-600\'}`}>';
  const replacement = '<span className={`flex-1 [&_p]:inline [&_p]:m-0 ${option.is_correct ? \'text-green-800 font-medium\' : \'text-slate-600\'}`}>';
  if (code.includes(target)) {
    code = code.replace(target, replacement);
    fs.writeFileSync(p, code, 'utf8');
    console.log('Successfully updated', p);
  } else {
    console.log('Target not found in', p);
  }
}

updateFile('next-app/components/ExamQuestions.jsx');
updateFile('src/components/ExamQuestions.jsx');
