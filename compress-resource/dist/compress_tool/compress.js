const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
/**
 * 递归遍历文件夹并复制指定类型的文件到对应的目标文件夹
 * @param {string} sourcePath - 源文件夹路径
 */
function extractFiles(sourcePath) {
    const startTime = Date.now();
    const targetDirs = ['jpgTemp', 'mp3Temp'].map(dir => path.join(__dirname, dir));
    targetDirs.forEach(dir => {
        if (!fs.existsSync(dir))
            fs.mkdirSync(dir, { recursive: true });
    });
    const counts = { png: 0, jpg: 0, mp3: 0 };
    const pngFiles = [];
    const extractedFiles = { jpg: [], mp3: [] };
    let completedTasks = 0;
    function checkAllComplete() {
        const activeTasks = (counts.png > 0 ? 1 : 0) + (counts.jpg > 0 ? 1 : 0) + (counts.mp3 > 0 ? 1 : 0);
        completedTasks++;
        if (completedTasks === activeTasks) {
            const endTime = Date.now();
            const totalTime = endTime - startTime;
            const hours = Math.floor(totalTime / 3600000);
            const minutes = Math.floor((totalTime % 3600000) / 60000);
            const seconds = Math.floor((totalTime % 60000) / 1000);
            console.log(`所有任务完成，总耗时: ${hours}时${minutes}分${seconds}秒`);
        }
    }
    function copyFileByType(filePath, fileName) {
        const ext = path.extname(fileName).toLowerCase();
        let targetDir, countKey;
        if (ext === '.png') {
            counts.png++;
            pngFiles.push(filePath);
        }
        else if (ext === '.jpg' || ext === '.jpeg') {
            targetDir = targetDirs[0];
            countKey = 'jpg';
            fs.copyFileSync(filePath, path.join(targetDir, fileName));
            counts[countKey]++;
            extractedFiles[countKey].push({ original: filePath, temp: path.join(targetDir, fileName) });
        }
        else if (ext === '.mp3') {
            targetDir = targetDirs[1];
            countKey = 'mp3';
            fs.copyFileSync(filePath, path.join(targetDir, fileName));
            counts[countKey]++;
            extractedFiles[countKey].push({ original: filePath, temp: path.join(targetDir, fileName) });
        }
        else {
            return;
        }
    }
    function traverseDirectory(currentPath) {
        fs.readdirSync(currentPath).forEach(item => {
            const itemPath = path.join(currentPath, item);
            const stat = fs.statSync(itemPath);
            if (stat.isDirectory()) {
                traverseDirectory(itemPath);
            }
            else {
                copyFileByType(itemPath, item);
            }
        });
    }
    if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isDirectory()) {
        console.log(sourcePath);
        throw new Error(`源路径不存在或不是文件夹: ${sourcePath}`);
    }
    traverseDirectory(sourcePath);
    console.log(`PNG: ${counts.png}, JPG: ${counts.jpg}, MP3: ${counts.mp3}, 总计: ${counts.png + counts.jpg + counts.mp3}`);
    if (counts.png > 0)
        compressPng(pngFiles, checkAllComplete);
    if (counts.jpg > 0)
        compressJpg(extractedFiles.jpg, checkAllComplete);
    if (counts.mp3 > 0)
        compressMp3(extractedFiles.mp3, checkAllComplete);
}
function compressMp3(files, callback) {
    let mp3TempDir = path.join(__dirname, 'mp3Temp');
    let mp3OutputDir = path.join(__dirname, 'mp3Output');
    if (!fs.existsSync(mp3OutputDir)) {
        fs.mkdirSync(mp3OutputDir, { recursive: true });
    }
    let success = 0, fail = 0;
    let total = files.length;
    files.forEach(fileInfo => {
        let outputFile = path.join(mp3OutputDir, path.basename(fileInfo.original));
        let lamePath = path.join(__dirname, 'lame.exe');
        exec(`"${lamePath}" -h --abr 24 --mp3input "${fileInfo.temp}" "${outputFile}"`, (err, stdout, stderr) => {
            if (err) {
                fail++;
            }
            else {
                success++;
                fs.copyFileSync(outputFile, fileInfo.original);
                fs.unlinkSync(fileInfo.temp);
                fs.unlinkSync(outputFile);
            }
            if (success + fail === total) {
                console.log(`MP3压缩完成: 成功${success}个, 失败${fail}个`);
                callback();
            }
        });
    });
}
function compressJpg(files, callback) {
    let jpgTempDir = path.join(__dirname, 'jpgTemp');
    let toolPath = path.join(__dirname, 'JPG-C_v4.0.21.902.exe');
    exec(`"${toolPath}" -m 1 -q 5 -di "${jpgTempDir}"`, (err, stdout, stderr) => {
        if (err) {
            console.log(`JPG压缩失败`);
            callback();
        }
        else {
            console.log(`JPG压缩完成`);
            files.forEach(fileInfo => {
                fs.copyFileSync(fileInfo.temp, fileInfo.original);
                fs.unlinkSync(fileInfo.temp);
            });
            callback();
        }
    });
}
function compressPng(files, callback) {
    let success = 0, fail = 0;
    let total = files.length;
    files.forEach(filePath => {
        let pngquantPath = path.join(__dirname, 'pngquant.exe');
        // exec(`"${pngquantPath}" -f --ext .png --speed 3 --quality 50-80 --skip-if-larger "${filePath}"`, (err, stdout, stderr) => {
        exec(`"${pngquantPath}" -f --ext .png --speed 3 --skip-if-larger "${filePath}"`, (err, stdout, stderr) => {
            if (err) {
                fail++;
            }
            else {
                success++;
            }
            if (success + fail === total) {
                console.log(`PNG压缩完成: 成功${success}个, 失败${fail}个`);
                callback();
            }
        });
    });
}
// const sourcePath = String.raw`D:\cocos\tool\wechatgame`;
// extractFiles(sourcePath);
module.exports = extractFiles;
