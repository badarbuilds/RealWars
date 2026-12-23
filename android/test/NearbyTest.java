package com.badarbuilds.realwars;
import java.net.*;
import java.util.*;
import com.badarbuilds.realwars.Nearby.Protocol;
public class NearbyTest {
    static class Device {
        InetAddress address;
        String id;
        Protocol protocol;
        List<String> events = new ArrayList<>();
        Device(int i) throws Exception {
            address=InetAddress.getByName("192.168.55."+(i+1));
            protocol = new Protocol(i==0 ? "Host" : "Phone", (to,data)->{
                if (to == null) id = data.split("\\|")[1];
                packets.add(()->{
                    for(Device p : devices) if(p!=this && (to==null || p.address.equals(to))) p.protocol.receive(address,data);
                });
                if (data.contains(code) && (to==null || !approved.contains(to))) throw new AssertionError("Code sent without approval");
            },events::add);
        }
        String next(String type) {
            if (events.isEmpty()) throw new AssertionError("Expected "+type);
            String item = events.remove(0);
            if (!item.contains("\"type\":\""+type+"\"")) throw new AssertionError(item + " Expected "+type);
            return item;
        }
    }
    static String code="0123456ABCDE";
    static Queue<Runnable> packets=new ArrayDeque<>();
    static List<Device> devices=new ArrayList<>();
    static Set<InetAddress> approved=new HashSet<>();
    static void flush(){while(!packets.isEmpty())packets.remove().run();}
    static void tick(int t){for(Device d:devices) d.protocol.tick(t);flush();}
    public static void main(String[] args) throws Exception {
        for(int i=0;i<6;i++) devices.add(new Device(i));
        tick(1000);
        Device host=devices.get(0);
        for(Device d:devices) {
            if(d.events.size()!=5) throw new AssertionError(d.events);
            d.events.clear();
            if(d!=host) host.protocol.invite(d.id,code);
        }
        flush();
        tick(3000);
        for(int i=1;i<6;i++){
            host.next("sent");
            Device d=devices.get(i);
            String event=d.next("invite");
            if(event.contains(code) || !d.events.isEmpty()) throw new AssertionError("premature or duplicate offer");
            String invite=event.split("\"id\":\"")[1].substring(0,32);
            if(i==1)d.protocol.answer(invite,false);
            else if(i>2) {approved.add(d.address);d.protocol.answer(invite,true);}
        }
        flush();host.next("declined");
        for(int i=3;i<6;i++)if(!devices.get(i).next("accepted").contains(code))throw new AssertionError();
        for(int t=5000;t<=33000;t+=2000)tick(t);
        host.next("expired");
        devices.get(2).next("expired");
        for(Device d:devices) if(!d.events.isEmpty())throw new AssertionError(d.events);
        System.out.println("PASS six-peer discovery, invite deduplication, explicit consent, decline, timeout, code delivery");
    }
}
