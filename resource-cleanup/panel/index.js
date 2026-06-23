'use strict';
let packageName = "resource-cleanup";
let fs = require('fs');
const path = require('path');
let packagePath = Editor.Package.getPath(packageName)
let allAssetInfos = {}
var Vue = require('./vue')
let configPath = path.join(packagePath, "config.json")

let loadConfig = function (configFilePath, defaultStr = '{}') {
    if (!fs.existsSync(configFilePath)) {
        return defaultStr
    }
    return fs.readFileSync(configFilePath);
}

let saveConfig = function (text, configFilePath) {
    let dirPath = path.dirname(configFilePath);
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath);
    }
    fs.writeFileSync(configFilePath, text);
};

exports.template = fs.readFileSync(packagePath + '/panel/index.html', 'utf8');
exports.style = fs.readFileSync(packagePath + '/panel/index.css', 'utf8');
exports.$ = {
    view: '#view'
};

exports.ready = async function () {
    // this.$.imageBtn.addEventListener('confirm', () => {});
    window.plugin = new Vue({
        el: this.$.view,
        data: {
            unUseArray: [],
            curSelect: 'image',
            bgStyle1: "background-color:#444",
            bgStyle2: "background-color:#333",
            styleHeigh1: "height: 110px;",
            styleHeigh2: "height: 50px;padding-top: 10px;",
            isLoading: true,
            mainSearchPath: "db://assets/**\/*",
            secondSearchPath: "",
            excludePath: ""
        },
        created() {
            let str = loadConfig(configPath)
            if (str != "{}") {
                let config = JSON.parse(str)
                this.mainSearchPath = config.mainSearchPath
                this.secondSearchPath = config.secondSearchPath
                this.excludePath = config.excludePath
            }
            this.init()
        },
        methods: {
            async onSelectSecondDir() {
                let openPath = path.join(Editor.Project.path, "assets")
                if (!fs.existsSync(openPath)) {
                    openPath = Editor.Project.path
                }

                let e = await Editor.Dialog.select({
                    title: "选择需要查找的文件夹",
                    path: openPath,
                    type: 'directory',
                });

                if (!e.canceled) {
                    let t = e.filePaths[0]
                    this.secondSearchPath = this.pathDeal(t)
                    this.saveConfig()
                }
            },
            async onSelectExcludeDir() {
                let openPath = path.join(Editor.Project.path, "assets")
                if (!fs.existsSync(openPath)) {
                    openPath = Editor.Project.path
                }

                let e = await Editor.Dialog.select({
                    title: "选择需要排除查找的文件夹",
                    path: openPath,
                    type: 'directory',
                });

                if (!e.canceled) {
                    let t = e.filePaths[0]
                    this.excludePath = this.pathDeal(t, false)
                    this.saveConfig()
                }
            },
            async onSelectMainDir() {
                let openPath = path.join(Editor.Project.path, "assets")
                if (!fs.existsSync(openPath)) {
                    openPath = Editor.Project.path
                }

                let e = await Editor.Dialog.select({
                    title: "选择需要查找的文件夹",
                    path: openPath,
                    type: 'directory',
                });

                if (!e.canceled) {
                    let t = e.filePaths[0]
                    this.mainSearchPath = this.pathDeal(t)
                    this.saveConfig()
                }
            },
            onMainPathReset() {
                this.mainSearchPath = "db://assets/**\/*"
                this.saveConfig()
            },
            onSecondPathReset() {
                this.secondSearchPath = ""
                this.saveConfig()
            },
            onExcludePathReset() {
                this.excludePath = ""
                this.saveConfig()
            },
            pathDeal(path, addFliter = true) {
                path = path.replace(/\\/g, '/')
                let porjectPath = Editor.Project.path.replace(/\\/g, '/') + "/"
                path = path.replace(porjectPath, "")
                if (path != "" && addFliter) {
                    if (path.endsWith('/')) {
                        path = path + "**\/*"
                    } else {
                        path = path + "/**\/*"
                    }
                    if (path.indexOf("db://") < 0) {
                        path = "db://" + path
                    }
                }
                return path
            },
            saveConfig() {
                let data = { "mainSearchPath": this.mainSearchPath, "secondSearchPath": this.secondSearchPath, "excludePath": this.excludePath }
                saveConfig(JSON.stringify(data), configPath)
            },
            //初始化
            async init() {
                this.isLoading = true
                allAssetInfos = {}
                let results = []
                let result1 = []
                if (this.mainSearchPath != "") {
                    results = await Editor.Message.request('asset-db', 'query-assets', { pattern: this.mainSearchPath })
                }
                if (this.secondSearchPath != "") {
                    result1 = await Editor.Message.request('asset-db', 'query-assets', { pattern: this.secondSearchPath })
                }

                for (let m = 0; m < result1.length; m++) {
                    results.push(result1[m])
                }

                let excludeFiles = ["typescript", "javascript", "directory"]
                let len = results.length
                for (let m = 0; m < len; m++) {
                    let result = results[m]
                    if (excludeFiles.indexOf(result.importer) >= 0) {
                        continue
                    }
                    if (this.excludePath != "" && result.path.indexOf(this.excludePath) >= 0) {
                        continue
                    }
                    let cacheData = {}
                    cacheData["file"] = result.file
                    cacheData["url"] = result.url
                    cacheData["path"] = result.path
                    cacheData["uuid"] = result.uuid
                    cacheData["type"] = result.type
                    cacheData["importer"] = result.importer
                    let subAssets = []
                    cacheData["subAssets"] = subAssets
                    let addSubAssets = function (uuid) {
                        if (uuid && uuid.length > 0) {
                            if (subAssets.indexOf(uuid) < 0) {
                                let index = uuid.indexOf("@")
                                if (index >= 0) {
                                    let add = uuid.substring(0, index)
                                    subAssets.push(add)
                                } else {
                                    subAssets.push(uuid)
                                }
                                subAssets.push(uuid)
                            }
                        }
                    }

                    let addAssets = function (assetsData) {
                        if (JSON.stringify(assetsData.subAssets) != "{}") {
                            for (let key in assetsData.subAssets) {
                                let data = assetsData.subAssets[key]
                                if (data && data.uuid) {
                                    addSubAssets(data.uuid)
                                }
                                if (data && data.subAssets) {
                                    addAssets(data.subAssets)
                                }
                            }
                        }
                    }

                    let addScript = function (assetsData) {
                        for (let key in assetsData) {
                            if (assetsData[key] && assetsData[key].__uuid__) {
                                addSubAssets(assetsData[key].__uuid__)
                            } else if (assetsData[key] instanceof Object) {
                                addScript(assetsData[key])
                            }
                        }
                    }

                    switch (result.importer) {
                        case "material":
                            var str = fs.readFileSync(result.file, 'utf-8')
                            var fileData = JSON.parse(str)
                            for (let i = 0; i < fileData._props.length; i++) {
                                let data = fileData._props[i]
                                if (data.mainTexture && data.mainTexture.__uuid__) {
                                    addSubAssets(data.mainTexture.__uuid__)
                                }
                            }
                            break
                        case "fbx":
                            var str = fs.readFileSync(result.file + ".meta", 'utf-8')
                            var fileData = JSON.parse(str)
                            var imageMetas = fileData.userData.imageMetas
                            if (imageMetas && imageMetas.length > 0) {
                                for (let i = 0; i < imageMetas.length; i++) {
                                    let data = imageMetas[i]
                                    if (data.remap) {//fbx 映射外部图片
                                        let uuid = await Editor.Message.request('asset-db', 'query-uuid', data.remap)
                                        addSubAssets(uuid)
                                    }
                                    if (data.uri) {//fbx内部图片
                                        addSubAssets(data.uri)
                                    }
                                }
                            }
                            break
                        case "image":
                            break
                        case "scene":
                        case "prefab":
                            var str = fs.readFileSync(result.file, 'utf-8')
                            var fileData = JSON.parse(str)
                            for (let i = 0; i < fileData.length; i++) {
                                let data = fileData[i]
                                if (data._spriteFrame && data._spriteFrame.__uuid__) {//add spriteframe
                                    addSubAssets(data._spriteFrame.__uuid__)
                                }
                                if (data._normalSprite && data._normalSprite.__uuid__) {
                                    addSubAssets(data._normalSprite.__uuid__)
                                }
                                if (data._hoverSprite && data._hoverSprite.__uuid__) {
                                    addSubAssets(data._hoverSprite.__uuid__)
                                }
                                if (data._pressedSprite && data._pressedSprite.__uuid__) {
                                    addSubAssets(data._pressedSprite.__uuid__)
                                }
                                if (data._disabledSprite && data._disabledSprite.__uuid__) {
                                    addSubAssets(data._disabledSprite.__uuid__)
                                }
                                if (data._atlas && data._atlas.__uuid__) {//add altas
                                    addSubAssets(data._atlas.__uuid__)
                                }
                                if (data.asset && data.asset.__uuid__) {//add assets (fbx)
                                    addSubAssets(data.asset.__uuid__)
                                }
                                if (data._font && data._font.__uuid__) {//add font  
                                    addSubAssets(data._font.__uuid__)
                                }
                                if (data._customMaterial && data._customMaterial.__uuid__) {//add mat
                                    addSubAssets(data._customMaterial.__uuid__)
                                }
                                if (data._clips && data._clips.length > 0) {// add animation
                                    for (let j = 0; j < data._clips.length; j++) {
                                        if (data._clips[j] && data._clips[j].__uuid__) {
                                            addSubAssets(data._clips[j].__uuid__)
                                        }
                                    }
                                }
                                if (data._skeletonData && data._skeletonData.__uuid__) {//add spine
                                    addSubAssets(data._skeletonData.__uuid__)
                                }
                                if (data._dragonAsset && data._dragonAsset.__uuid__) {//add dragonAsset
                                    addSubAssets(data._dragonAsset.__uuid__)
                                }
                                if (data._dragonAtlasAsset && data._dragonAtlasAsset.__uuid__) {//add dragonAtlasAsset
                                    addSubAssets(data._dragonAtlasAsset.__uuid__)
                                }

                                if (data.__type__.indexOf("cc.") < 0) {//自定义脚本挂载
                                    addScript(data)
                                }
                            }
                            break
                        case "dragonbones":
                            let path1 = result.path.slice(0, result.path.length - 3)
                            let altasPath1 = path1 + "tex.json"
                            let texPath1 = path1 + "tex.png"
                            let jsonUuid1 = await Editor.Message.request('asset-db', 'query-uuid', altasPath1)
                            let texUuid1 = await Editor.Message.request('asset-db', 'query-uuid', texPath1)
                            addSubAssets(jsonUuid1)
                            addSubAssets(texUuid1)
                            break
                        case "spine-data":
                            let path2 = result.path
                            let altasPath2 = path2 + ".atlas"
                            let texPath2 = path2 + ".png"
                            let texPath3 = path2 + "2.png"
                            let texPath4 = path2 + "3.png"
                            let jsonUuid2 = await Editor.Message.request('asset-db', 'query-uuid', altasPath2)
                            let texUuid2 = await Editor.Message.request('asset-db', 'query-uuid', texPath2)
                            addSubAssets(jsonUuid2)
                            addSubAssets(texUuid2)
                            let texUuid3 = await Editor.Message.request('asset-db', 'query-uuid', texPath3)
                            if (texUuid3) {
                                addSubAssets(texUuid3)
                            }
                            let texUuid4 = await Editor.Message.request('asset-db', 'query-uuid', texPath4)
                            if (texUuid4) {
                                addSubAssets(texUuid4)
                            }
                            break
                        case "particle":
                        case "bitmap-font":
                        case "sprite-atlas":
                            var str = fs.readFileSync(result.file + ".meta", 'utf-8')
                            var fileData = JSON.parse(str)
                            if (fileData.userData.textureUuid) {
                                addSubAssets(fileData.userData.textureUuid)
                            }
                            break
                        case "animation-clip":
                            var str = fs.readFileSync(result.file, 'utf-8')
                            var fileData = JSON.parse(str)
                            var animData = fileData
                            var objectCurve = null
                            if (fileData.length > 0) {
                                animData = fileData[0]
                                objectCurve = fileData[Object.keys(fileData).length - 1]
                            }

                            for (let i = 0; i < fileData.length || 0; i++) {
                                if (fileData[i].__type__ == "cc.ObjectCurve") {
                                    let values = fileData[i]._values
                                    for (let j = 0; j < values.length; j++) {
                                        let data = values[j]
                                        if (data.__expectedType__ && data.__expectedType__ == "cc.SpriteFrame") {
                                            addSubAssets(data.__uuid__)
                                        }
                                    }
                                }
                            }

                            if (objectCurve && objectCurve._values && objectCurve._values.length > 0) {
                                for (let i = 0; i < objectCurve._values.length; i++) {
                                    let data = objectCurve._values[i]
                                    if (data.__expectedType__ && data.__expectedType__ == "cc.SpriteFrame") {
                                        addSubAssets(data.__uuid__)
                                    }
                                }
                            }

                            if (animData._curves && animData._curves.length > 0) {
                                for (let i = 0; i < animData._curves.length; i++) {
                                    let data = animData._curves[i]
                                    if (data.values && data.values.length > 0) {
                                        for (let j = 0; j < data.values.length; j++) {
                                            let uData = data.values[i]
                                            if (uData && uData.__uuid__) {
                                                addSubAssets(uData.__uuid__)
                                            }
                                        }
                                    }
                                }
                            }
                            break
                        case "texture-cube":
                            var str = fs.readFileSync(result.file + ".meta", 'utf-8')
                            var fileData = JSON.parse(str)
                            if (fileData.userData.left) {
                                addSubAssets(fileData.userData.left)
                            }
                            if (fileData.userData.right) {
                                addSubAssets(fileData.userData.right)
                            }
                            if (fileData.userData.top) {
                                addSubAssets(fileData.userData.top)
                            }
                            if (fileData.userData.bottom) {
                                addSubAssets(fileData.userData.bottom)
                            }
                            if (fileData.userData.front) {
                                addSubAssets(fileData.userData.front)
                            }
                            if (fileData.userData.back) {
                                addSubAssets(fileData.userData.back)
                            }
                            break
                        default:
                            break
                    }

                    if (!allAssetInfos[result.importer]) {
                        allAssetInfos[result.importer] = []
                    }
                    allAssetInfos[result.importer].push(cacheData)
                }
                this.filterAssetsUnuseByType("image")
            },
            filterAssetsUnuseByType(type) {
                this.isLoading = true
                this.progressValue = 0
                this.unUseArray = []
                let checkAssetInfos = allAssetInfos[type]
                if (checkAssetInfos && checkAssetInfos.length > 0) {
                    let length = checkAssetInfos.length
                    for (let i = 0; i < length; i++) {
                        let assetData = checkAssetInfos[i]
                        if (!this.hasUseByOther(type, assetData.uuid)) {
                            this.unUseArray.push(assetData)
                        }
                    }
                }
                this.curSelect = type
                this.isLoading = false
                console.log("【resource-cleanup】 " + type + "类型查询完毕，未引用个数为：" + this.unUseArray.length)
            },
            hasUseByOther(type, uuid) {
                for (let key in allAssetInfos) {
                    if (key != type) {
                        let length = allAssetInfos[key].length
                        for (let i = 0; i < length; i++) {
                            let assetsData = allAssetInfos[key][i]
                            if (assetsData.subAssets.indexOf(uuid) >= 0) {
                                return true
                            }
                        }
                    }
                }
                return false
            },
            onBtnClickDel(index) {//删除按钮点击
                let length = this.unUseArray.length
                if (index < length) {
                    let uuid = this.unUseArray[index].uuid
                    let importer = this.unUseArray[index].importer
                    let url = this.unUseArray[index].url
                    this.unUseArray.splice(index, 1)
                    this.removeAssetFromArray(importer, uuid, url)
                }
            },
            deleteAllBtnClick() {
                let length = this.unUseArray.length
                for (let i = 0; i < length; i++) {
                    this.removeAssetFromArray(this.unUseArray[i].importer, this.unUseArray[i].uuid, this.unUseArray[i].url)
                }
                this.unUseArray = []
            },
            async removeAssetFromArray(importer, uuid, url) {
                let length = allAssetInfos[importer].length
                for (let i = 0; i < length; i++) {
                    let assetsData = allAssetInfos[importer][i]
                    if (assetsData.uuid == uuid) {
                        allAssetInfos[importer].splice(i, 1)
                        break
                    }
                }
                await Editor.Message.request('asset-db', 'delete-asset', url)
                console.log("【resource-cleanup】 " + "已删除文件：" + url)
            },
        }
    });
};

