package remote

import (
	"syscall"
	"unsafe"
)

// machineGUID is Windows' own id for this installation, read as core reads it
// (packages/core/src/machine.ts), or "".
func machineGUID() string {
	path, _ := syscall.UTF16PtrFromString(`SOFTWARE\Microsoft\Cryptography`)
	name, _ := syscall.UTF16PtrFromString("MachineGuid")
	var key syscall.Handle
	const wow64Key = 0x0100 // KEY_WOW64_64KEY: the real one, whatever this build is
	if syscall.RegOpenKeyEx(syscall.HKEY_LOCAL_MACHINE, path, 0, syscall.KEY_QUERY_VALUE|wow64Key, &key) != nil {
		return ""
	}
	defer func() { _ = syscall.RegCloseKey(key) }()
	var buf [128]uint16
	kind, n := uint32(0), uint32(len(buf)*2)
	if syscall.RegQueryValueEx(key, name, nil, &kind, (*byte)(unsafe.Pointer(&buf[0])), &n) != nil || kind != syscall.REG_SZ {
		return ""
	}
	return syscall.UTF16ToString(buf[:])
}
